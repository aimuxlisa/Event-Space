"""Проекты и сохранение сцены с проверкой ревизии (SPEC §18, ARCHITECTURE §5.3)."""

import uuid
from datetime import UTC, date, datetime
from typing import Any

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.errors import AppError
from app.modules.auth.models import User
from app.modules.projects.models import Project
from app.modules.projects.scene_schema import SceneDoc

# Рабочее ограничение: защищает базу от бесконечного создания проектов.
PROJECTS_PER_USER_MAX = 200
NOT_FOUND = AppError(404, "not_found", "Проект не найден.")
# Отличает «поле не передано» от «передано null» в PATCH.
_UNSET: Any = object()


def now() -> datetime:
    return datetime.now(UTC)


def _derived(scene: SceneDoc) -> dict[str, Any]:
    """Поля для списка проектов, вычисляемые из документа при каждом сохранении (DATABASE §4)."""
    return {
        "space_type": scene.space.type,
        "space_kind": scene.space.kind,
        "guests": scene.event.guests,
        "item_count": len(scene.items),
        "schema_version": scene.schemaVersion,
    }


def _dump(scene: SceneDoc) -> dict[str, Any]:
    return scene.model_dump(mode="json")


def owned(db: Session, owner_id: uuid.UUID, project_id: uuid.UUID, *, include_deleted: bool = False, lock: bool = False) -> Project:
    """Проект владельца. Чужой и несуществующий — одинаково 404 (SPEC §19)."""
    stmt = select(Project).where(Project.id == project_id, Project.owner_id == owner_id)
    if not include_deleted:
        stmt = stmt.where(Project.deleted_at.is_(None))
    if lock:
        stmt = stmt.with_for_update()
    p = db.scalar(stmt)
    if p is None:
        raise NOT_FOUND
    return p


def list_projects(db: Session, owner_id: uuid.UUID, *, trash: bool = False) -> list[Project]:
    stmt = select(Project).where(Project.owner_id == owner_id)
    stmt = stmt.where(Project.deleted_at.is_not(None) if trash else Project.deleted_at.is_(None))
    order = Project.deleted_at.desc() if trash else Project.updated_at.desc()
    return list(db.scalars(stmt.order_by(order, Project.id).limit(PROJECTS_PER_USER_MAX)))


def _check_quota(db: Session, owner_id: uuid.UUID) -> None:
    count = db.scalar(select(func.count()).select_from(Project).where(Project.owner_id == owner_id, Project.deleted_at.is_(None))) or 0
    if count >= PROJECTS_PER_USER_MAX:
        raise AppError(409, "too_many_projects", f"Можно хранить до {PROJECTS_PER_USER_MAX} проектов. Удалите ненужные.")


def create(db: Session, owner_id: uuid.UUID, name: str, scene: SceneDoc, event_type: str | None, event_date: date | None) -> Project:
    _check_quota(db, owner_id)
    # Первый созданный проект завершает опрос после регистрации (PRD FR-06).
    db.execute(update(User).where(User.id == owner_id, User.onboarding_done.is_(False)).values(onboarding_done=True))
    p = Project(owner_id=owner_id, name=name, scene=_dump(scene), event_type=event_type, event_date=event_date, revision=1, **_derived(scene))
    db.add(p)
    db.flush()
    db.refresh(p)
    return p


def save_scene(db: Session, owner_id: uuid.UUID, project_id: uuid.UUID, base_revision: int, scene: SceneDoc) -> Project:
    """Сохранение «только если никто не сохранил раньше»: один UPDATE с условием на ревизию."""
    owned(db, owner_id, project_id)  # 404 для чужого и удалённого
    t = now()
    res = db.execute(
        update(Project)
        .where(Project.id == project_id, Project.owner_id == owner_id, Project.deleted_at.is_(None), Project.revision == base_revision)
        .values(scene=_dump(scene), revision=Project.revision + 1, updated_at=t, **_derived(scene))
        .returning(Project.id)
    )
    if res.first() is None:
        raise AppError(409, "revision_conflict", "Проект изменён в другой вкладке или на другом устройстве.")
    db.expire_all()
    return owned(db, owner_id, project_id)


def rename_or_update(db: Session, p: Project, name: str | None, event_type: str | None | object, event_date: date | None | object) -> Project:
    if name is not None:
        p.name = name
    if event_type is not _UNSET:
        p.event_type = event_type  # type: ignore[assignment]
    if event_date is not _UNSET:
        p.event_date = event_date  # type: ignore[assignment]
    p.updated_at = now()
    db.flush()
    return p


def duplicate(db: Session, owner_id: uuid.UUID, src: Project) -> Project:
    _check_quota(db, owner_id)
    base = f"Копия — {src.name}"
    p = Project(
        owner_id=owner_id,
        name=base[:100],
        scene=src.scene,
        event_type=src.event_type,
        event_date=src.event_date,
        mode=src.mode,
        revision=1,
        space_type=src.space_type,
        space_kind=src.space_kind,
        guests=src.guests,
        item_count=src.item_count,
        schema_version=src.schema_version,
    )
    db.add(p)
    db.flush()
    db.refresh(p)
    return p


def trash(db: Session, p: Project) -> None:
    p.deleted_at = now()
    db.flush()


def restore(db: Session, owner_id: uuid.UUID, p: Project) -> Project:
    if p.deleted_at is None:
        return p
    _check_quota(db, owner_id)
    p.deleted_at = None
    p.updated_at = now()
    db.flush()
    return p


def touch_opened(db: Session, p: Project) -> None:
    p.last_opened_at = now()
    db.flush()

