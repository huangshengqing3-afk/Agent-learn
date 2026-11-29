"""The workspace image ticket admits one dispatch even across concurrent submits."""

import asyncio
from contextlib import asynccontextmanager
from types import SimpleNamespace
from unittest.mock import AsyncMock
from uuid import uuid4

import httpx2
import pytest
from a13n_service.resources.assets import image_jobs


@pytest.mark.anyio
async def test_concurrent_job_replays_provider_rejection(service: SimpleNamespace, monkeypatch: pytest.MonkeyPatch):
    provider = await service.client.post(
        service.api + "/model-providers",
        json={"type": "zhipu", "name": "Test GLM", "credential": {"api_key": "test-credential"}},
    )
    assert provider.status_code == 201
    rejected = httpx2.Response(429, json={"error": {"message": "Insufficient quota"}})
    upstream = AsyncMock(return_value=rejected)

    @asynccontextmanager
    async def fake_http(*args, **kwargs):
        yield SimpleNamespace(post=upstream)

    monkeypatch.setattr(image_jobs, "open_http", fake_http)
    route = f"{service.api}/image-jobs/{uuid4()}"
    body = {"prompt": "A paper clip"}
    assert (await service.client.get(route)).status_code == 404
    first, second = await asyncio.gather(*(service.client.put(route, json=body) for _ in range(2)))
    assert first.status_code == second.status_code == 202
    status = (await service.client.get(route)).json()
    assert status == {"state": "failed", "message": "Zhipu (429): Insufficient quota", "asset": None}
    assert (await service.client.put(route, json=body)).json() == status
    assert (await service.client.put(route, json={"prompt": "A different image"})).status_code == 409
    upstream.assert_awaited_once()
    assert upstream.await_args.kwargs["json"] == {"model": "glm-image", "prompt": body["prompt"], "size": "1280x1280"}
