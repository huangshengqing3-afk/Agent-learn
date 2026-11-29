"""Workspace text-to-image jobs. A committed UUID reserves the single upstream dispatch."""

import asyncio
from datetime import timedelta
from typing import Literal
from urllib.parse import urlsplit
from uuid import UUID

from a13n_harness.providers.endpoint_policy import EndpointPolicy, EndpointPolicyError
from a13n_harness.providers.model.credentials import ApiKeyCredential
from fastapi import APIRouter, BackgroundTasks
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert

from a13n_service.infra.db import now, short_session, transaction
from a13n_service.infra.errors import ServiceError, conflict, not_found
from a13n_service.infra.outbound import open_http
from a13n_service.resources.assets import service as assets
from a13n_service.resources.assets.image_job_table import ImageJobRow
from a13n_service.resources.assets.schemas import Asset, AssetCreate
from a13n_service.resources.assets.tables import AssetRow
from a13n_service.resources.providers.service import resolve_provider
from a13n_service.resources.providers.tables import ModelProviderRow
from a13n_service.resources.requests import CurrentRuntime
from a13n_service.resources.runtime import Runtime
from a13n_service.resources.uploads import service as uploads
from a13n_service.tenancy.access import workspace_scope
from a13n_service.tenancy.authorize import Principal
from a13n_service.tenancy.requests import Actor, WorkspaceId, spend_upload_budget

router = APIRouter(prefix="/api/v1/image-jobs", tags=["assets"])
endpoint = "https://open.bigmodel.cn/api/paas/v4/images/generations"


class ImageJobInput(BaseModel):
    prompt: str = Field(min_length=1, max_length=1000, pattern=r"\S")


class ImageJobStatus(BaseModel):
    state: Literal["queued", "done", "failed"]
    message: str | None = None
    asset: Asset | None = None


class _ImageDownloadPolicy(EndpointPolicy):
    """Validate the destination of a signed provider result without treating its signature as configuration."""

    async def validate(self, endpoint: str) -> str:
        parsed = urlsplit(endpoint)
        if parsed.scheme != "https" or any(c.isspace() or ord(c) < 32 for c in endpoint):
            raise EndpointPolicyError("Invalid image download destination")
        await super().validate(parsed._replace(query="").geturl())
        return endpoint


async def generate(runtime: Runtime, actor: Principal, ws: str, ticket: str, prompt: str) -> None:
    asset_id = message = None
    try:
        async with asyncio.timeout(210):
            await spend_upload_budget(runtime, actor.id)
            async with short_session(runtime.storage) as session:
                scope = await workspace_scope(session, actor, ws, "run")
                provider_id = await session.scalar(
                    select(ModelProviderRow.id)
                    .where(
                        ModelProviderRow.workspace_id == ws,
                        ModelProviderRow.enabled,
                        ModelProviderRow.type == "zhipu",
                    )
                    .order_by(ModelProviderRow.created_at, ModelProviderRow.id)
                    .limit(1)
                )
                if not provider_id:
                    raise ServiceError("unavailable", "Enable a Zhipu provider in this workspace")
                provider = await resolve_provider(session, actor, ModelProviderRow, scope, provider_id)
            if (
                provider.config.get("base_url")
                and provider.config["base_url"].rstrip("/") != endpoint.rsplit("/images", 1)[0]
            ):
                raise ServiceError("unavailable", "Image generation requires the standard Zhipu API endpoint")
            secret = ApiKeyCredential.model_validate(provider.reveal_credential(runtime.keys)).api_key
            async with open_http(
                runtime.endpoint_policy,
                timeout=160,
                max_bytes=64 * 1024,
            ) as http:
                response = await http.post(
                    endpoint,
                    headers={"Authorization": "Bearer " + secret.get_secret_value()},
                    json={"model": "glm-image", "prompt": prompt, "size": "1280x1280"},
                )
                if not response.is_success:
                    try:
                        detail = response.json()["error"]["message"]
                    except (ValueError, KeyError, TypeError):
                        detail = response.reason_phrase
                    raise ServiceError("unavailable", f"Zhipu ({response.status_code}): {str(detail)[:350]}")
                url = response.json()["data"][0]["url"]
                if not isinstance(url, str) or not url.startswith("https://"):
                    raise ServiceError("unavailable", "Zhipu returned no downloadable image")
            # No authorization header, cookies or redirects from the generation client.
            async with open_http(
                _ImageDownloadPolicy(configuration=runtime.endpoint_policy.configuration, require_https=True),
                timeout=40,
                max_bytes=min(
                    32 * 1024 * 1024, runtime.settings.objects.upload_bytes, runtime.settings.objects.max_bytes
                ),
            ) as download:
                image = await download.get(url)
                if not image.is_success:
                    raise ServiceError("unavailable", f"Image download failed (HTTP {image.status_code})")
            content = image.content
            if content.startswith(b"\x89PNG\r\n\x1a\n"):
                ext, mime = "png", "image/png"
            elif content.startswith(b"\xff\xd8\xff"):
                ext, mime = "jpg", "image/jpeg"
            elif content[:4] == b"RIFF" and content[8:12] == b"WEBP":
                ext, mime = "webp", "image/webp"
            else:
                raise ServiceError("unavailable", "Zhipu returned an unreadable image")
            filename = f"glm-image-{ticket[:8]}.{ext}"
            upload = await uploads.stage(
                runtime.storage,
                runtime.objects,
                actor,
                ws,
                request_key="image-job-" + ticket,
                filename=filename,
                content_type=mime,
                content=content,
            )
            asset, _ = await assets.create_asset(
                runtime.storage,
                actor,
                ws,
                AssetCreate(upload_id=upload.upload_id, name=filename),
                source={"image_job_id": ticket, "model": "glm-image"},
            )
            asset_id = asset.id
    except ServiceError as error:
        message = error.message
    except (TimeoutError, OSError):
        message = "Image generation connection timed out"
    except Exception as error:
        # Transport exception strings may contain a signed download URL.
        message = f"Image generation failed ({type(error).__name__})"
    async with transaction(runtime.storage) as session:
        row = await session.get_one(ImageJobRow, (ws, actor.id, ticket))
        row.asset_id, row.message, row.state = asset_id, message, "done" if asset_id else "failed"


@router.get("/{job_id}", response_model=ImageJobStatus, openapi_extra={"x-a13n-mcp": True})
async def get_image_job(
    job_id: UUID, workspace_id: WorkspaceId, actor: Actor, runtime: CurrentRuntime
) -> ImageJobStatus:
    async with short_session(runtime.storage) as session:
        await workspace_scope(session, actor, workspace_id, "read")
        row = await session.get(ImageJobRow, (workspace_id, actor.id, str(job_id)))
        if row is None:
            raise not_found("image_job", str(job_id))
        if row.state == "queued" and await now(session) - row.created_at > timedelta(minutes=5):
            saved = await session.scalar(
                select(AssetRow.id).where(
                    AssetRow.workspace_id == workspace_id,
                    AssetRow.created_by_id == actor.id,
                    AssetRow.source["image_job_id"].as_string() == str(job_id),
                )
            )
            if not saved:
                return ImageJobStatus(state="failed", message="Image generation was interrupted")
            status, asset_id = ImageJobStatus(state="done"), saved
        else:
            status = ImageJobStatus.model_validate({"state": row.state, "message": row.message})
            asset_id = row.asset_id
    if asset_id:
        status.asset = await assets.get_asset(runtime.storage, actor, workspace_id, asset_id)
    return status


@router.put("/{job_id}", response_model=ImageJobStatus, status_code=202)
async def submit_image_job(
    job_id: UUID,
    body: ImageJobInput,
    workspace_id: WorkspaceId,
    actor: Actor,
    runtime: CurrentRuntime,
    background: BackgroundTasks,
) -> ImageJobStatus:
    ticket, prompt = str(job_id), body.prompt.strip()
    async with transaction(runtime.storage) as session:
        await workspace_scope(session, actor, workspace_id, "run")
        await workspace_scope(session, actor, workspace_id, "write")
        created = await session.scalar(
            insert(ImageJobRow)
            .values(workspace_id=workspace_id, principal_id=actor.id, id=ticket, prompt=prompt, state="queued")
            .on_conflict_do_nothing()
            .returning(ImageJobRow.id)
        )
        if not created:
            row = await session.get_one(ImageJobRow, (workspace_id, actor.id, ticket))
            if row.prompt != prompt:
                raise conflict("image_job", ticket, "prompt_mismatch")
    if created:
        background.add_task(generate, runtime, actor, workspace_id, ticket, prompt)
        return ImageJobStatus(state="queued")
    return await get_image_job(job_id, workspace_id, actor, runtime)
