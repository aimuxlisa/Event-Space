"""Проекты, версии, избранное (DATABASE §4)."""

import uuid
from datetime import date, datetime
from typing import Any

from sqlalchemy import CheckConstraint, Date, DateTime, ForeignKey, Index, Integer, PrimaryKeyConstraint, String, Text, func, text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base

EVENT_TYPES = (
    "wedding", "gender_party", "birthday", "anniversary", "corporate",
    "conference", "exhibition", "concert", "decor_only", "custom",
)  # fmt: skip


class Project(Base):
    __tablename__ = "projects"
    __table_args__ = (
        CheckConstraint("char_length(name) between 1 and 100", name="name_length"),
        CheckConstraint("space_kind in ('indoor','outdoor')", name="space_kind"),
        CheckConstraint("mode in ('parametric','photo')", name="mode"),
        CheckConstraint("guests is null or guests between 1 and 2000", name="guests"),
        CheckConstraint("revision >= 1", name="revision"),
        Index("ix_projects_owner_updated", "owner_id", text("updated_at DESC"), postgresql_where=text("deleted_at IS NULL")),
        Index("ix_projects_event_date", "event_date", postgresql_where=text("event_date IS NOT NULL AND deleted_at IS NULL")),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))
    owner_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    name: Mapped[str] = mapped_column(String(100))
    space_type: Mapped[str] = mapped_column(Text)
    space_kind: Mapped[str] = mapped_column(Text)
    event_type: Mapped[str | None] = mapped_column(Text)
    event_date: Mapped[date | None] = mapped_column(Date)
    guests: Mapped[int | None] = mapped_column(Integer)
    mode: Mapped[str] = mapped_column(Text, server_default="parametric")
    scene: Mapped[dict[str, Any]] = mapped_column(JSONB)
    schema_version: Mapped[int] = mapped_column(Integer)
    revision: Mapped[int] = mapped_column(Integer, server_default=text("1"))
    item_count: Mapped[int] = mapped_column(Integer, server_default=text("0"))
    thumbnail_file: Mapped[str | None] = mapped_column(Text)
    last_opened_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class ProjectVersion(Base):
    """Снимки документа для восстановления (SPEC §18). API — задача 11.4."""

    __tablename__ = "project_versions"
    __table_args__ = (
        CheckConstraint("kind in ('auto','named','before_geometry','before_restore')", name="kind"),
        Index("ix_project_versions_project_created", "project_id", text("created_at DESC")),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))
    project_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("projects.id", ondelete="CASCADE"))
    revision: Mapped[int] = mapped_column(Integer)
    scene: Mapped[dict[str, Any]] = mapped_column(JSONB)
    schema_version: Mapped[int] = mapped_column(Integer)
    kind: Mapped[str] = mapped_column(Text)
    label: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Favorite(Base):
    """Избранные элементы каталога (задача 8.9)."""

    __tablename__ = "favorites"
    __table_args__ = (PrimaryKeyConstraint("user_id", "catalog_id", name="pk_favorites"),)

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    catalog_id: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
