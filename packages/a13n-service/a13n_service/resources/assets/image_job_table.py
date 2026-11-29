"""One durable submission per workspace, principal and client request UUID."""

from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, String, func
from sqlalchemy.orm import Mapped, mapped_column

from a13n_service.infra.db import Base


class ImageJobRow(Base):
    __tablename__ = "image_generation_jobs"
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id"), primary_key=True)
    principal_id: Mapped[str] = mapped_column(ForeignKey("principals.id"), primary_key=True)
    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    prompt: Mapped[str]
    state: Mapped[str]
    message: Mapped[str | None]
    asset_id: Mapped[str | None] = mapped_column(ForeignKey("assets.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
