"""Маршруты /api/projects/* (ARCHITECTURE §5.1). Доступ — только владелец; чужой проект — 404."""

import uuid
from datetime import date, datetime
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, Request, Response, status
from fastapi.exceptions import RequestValidationError
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, ValidationError
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import current_user
from app.errors import AppError
from app.modules.auth.models import User
from app.modules.projects import service
from app.modules.projects.models import Project
from app.modules.projects.scene_schema import DOC_BYTES_MAX, SceneDoc

router = APIRouter(prefix="/projects", tags=["проекты"])

EventType = Literal["wedding", "gender_party", "birthday", "anniversary", "corporate", "conference", "exhibition", "concert", "decor_only", "custom"]
ProjectName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
# Документ до 2 МБ плюс поля конверта запроса.
BODY_MAX = DOC_BYTES_MAX + 16 * 1024


class CreateIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: ProjectName
    eventType: EventType | None = None
    eventDate: date | None = None
    scene: SceneDoc


class SaveSceneIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    baseRevision: Annotated[int, Field(ge=1)]
    scene: SceneDoc


class PatchIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: ProjectName | None = None
    eventType: EventType | None = None
    eventDate: date | None = None


class ProjectOut(BaseModel):
    id: uuid.UUID
    name: str
    spaceType: str
    spaceKind: str
    eventType: str | None
    eventDate: date | None
    guests: int | None
    itemCount: int
    revision: int
    mode: str
    createdAt: datetime
    updatedAt: datetime
    lastOpenedAt: datetime | None
    deletedAt: datetime | None


class ProjectFullOut(ProjectOut):
    scene: dict[str, Any]


class SceneOut(BaseModel):
    revision: int
    updatedAt: datetime
    scene: dict[str, Any] | None = None


def out(p: Project) -> ProjectOut:
    return ProjectOut(
        id=p.id,
        name=p.name,
        spaceType=p.space_type,
        spaceKind=p.space_kind,
        eventType=p.event_type,
        eventDate=p.event_date,
        guests=p.guests,
        itemCount=p.item_count,
        revision=p.revision,
        mode=p.mode,
        createdAt=p.created_at,
        updatedAt=p.updated_at,
        lastOpenedAt=p.last_opened_at,
        deletedAt=p.deleted_at,
    )


async def raw_body(request: Request) -> bytes:
    """Тело читается вручную: размер проверяется до разбора (413)."""
    length = request.headers.get("content-length")
    if length is not None and length.isdigit() and int(length) > BODY_MAX:
        raise AppError(413, "too_large", "Проект слишком большой (больше 2 МБ).")
    raw = await request.body()
    if len(raw) > BODY_MAX:
        raise AppError(413, "too_large", "Проект слишком большой (больше 2 МБ).")
    return raw


def _parse(raw: bytes, model: type[BaseModel]) -> Any:
    """Строгий разбор JSON: сцена проверяется той же схемой, что и общие примеры."""
    try:
        return model.model_validate_json(raw)
    except ValidationError as e:
        # Тот же формат ошибки, что и у обычной проверки полей (errors.py).
        errors = [{**err, "loc": ("body", *err["loc"])} for err in e.errors(include_url=False)]
        raise RequestValidationError(errors) from e


@router.get("", response_model=list[ProjectOut])
def list_projects(trash: bool = False, user: User = Depends(current_user), db: Session = Depends(get_db)) -> list[ProjectOut]:
    return [out(p) for p in service.list_projects(db, user.id, trash=trash)]


@router.post("", response_model=ProjectFullOut, status_code=status.HTTP_201_CREATED, openapi_extra={"requestBody": {"content": {"application/json": {"schema": CreateIn.model_json_schema()}}}})
def create_project(raw: bytes = Depends(raw_body), user: User = Depends(current_user), db: Session = Depends(get_db)) -> ProjectFullOut:
    body: CreateIn = _parse(raw, CreateIn)
    p = service.create(db, user.id, body.name, body.scene, body.eventType, body.eventDate)
    db.commit()
    return ProjectFullOut(**out(p).model_dump(), scene=p.scene)


@router.get("/{project_id}", response_model=ProjectFullOut)
def get_project(project_id: uuid.UUID, user: User = Depends(current_user), db: Session = Depends(get_db)) -> ProjectFullOut:
    p = service.owned(db, user.id, project_id)
    service.touch_opened(db, p)
    db.commit()
    return ProjectFullOut(**out(p).model_dump(), scene=p.scene)


@router.patch("/{project_id}", response_model=ProjectOut)
def patch_project(project_id: uuid.UUID, body: PatchIn, user: User = Depends(current_user), db: Session = Depends(get_db)) -> ProjectOut:
    p = service.owned(db, user.id, project_id)
    sent = body.model_fields_set
    service.rename_or_update(
        db,
        p,
        body.name,
        body.eventType if "eventType" in sent else service._UNSET,
        body.eventDate if "eventDate" in sent else service._UNSET,
    )
    db.commit()
    return out(p)


@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_project(project_id: uuid.UUID, user: User = Depends(current_user), db: Session = Depends(get_db)) -> Response:
    """В корзину (SPEC §18); окончательное удаление через 30 дней — задача 11.5."""
    service.trash(db, service.owned(db, user.id, project_id))
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{project_id}/restore", response_model=ProjectOut)
def restore_project(project_id: uuid.UUID, user: User = Depends(current_user), db: Session = Depends(get_db)) -> ProjectOut:
    p = service.restore(db, user.id, service.owned(db, user.id, project_id, include_deleted=True))
    db.commit()
    return out(p)


@router.post("/{project_id}/duplicate", response_model=ProjectOut, status_code=status.HTTP_201_CREATED)
def duplicate_project(project_id: uuid.UUID, user: User = Depends(current_user), db: Session = Depends(get_db)) -> ProjectOut:
    p = service.duplicate(db, user.id, service.owned(db, user.id, project_id))
    db.commit()
    return out(p)


@router.get("/{project_id}/scene", response_model=SceneOut)
def get_scene(project_id: uuid.UUID, user: User = Depends(current_user), db: Session = Depends(get_db)) -> SceneOut:
    p = service.owned(db, user.id, project_id)
    return SceneOut(revision=p.revision, updatedAt=p.updated_at, scene=p.scene)


@router.put("/{project_id}/scene", response_model=SceneOut, openapi_extra={"requestBody": {"content": {"application/json": {"schema": SaveSceneIn.model_json_schema()}}}})
def save_scene(project_id: uuid.UUID, raw: bytes = Depends(raw_body), user: User = Depends(current_user), db: Session = Depends(get_db)) -> SceneOut:
    body: SaveSceneIn = _parse(raw, SaveSceneIn)
    p = service.save_scene(db, user.id, project_id, body.baseRevision, body.scene)
    db.commit()
    return SceneOut(revision=p.revision, updatedAt=p.updated_at)
