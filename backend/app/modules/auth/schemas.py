import uuid
from datetime import datetime
from typing import Annotated
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import AfterValidator, BaseModel, ConfigDict, EmailStr, Field, StringConstraints

from app.security import PASSWORD_MAX, PASSWORD_MIN


def _normalize_email(v: str) -> str:
    return v.strip().lower()


def _clean_name(v: str) -> str:
    v = " ".join(v.split())
    if not v:
        raise ValueError("Имя не может быть пустым")
    return v


def _check_timezone(v: str) -> str:
    try:
        ZoneInfo(v)
    except (ZoneInfoNotFoundError, ValueError) as e:
        raise ValueError("Неизвестный часовой пояс") from e
    return v


Email = Annotated[EmailStr, StringConstraints(max_length=254), AfterValidator(_normalize_email)]
Password = Annotated[str, StringConstraints(min_length=PASSWORD_MIN, max_length=PASSWORD_MAX)]
Name = Annotated[str, StringConstraints(min_length=1, max_length=80), AfterValidator(_clean_name)]
Timezone = Annotated[str, StringConstraints(max_length=64), AfterValidator(_check_timezone)]


class Strict(BaseModel):
    # Лишние поля (например, role) отклоняются — защита от массового присвоения (TESTING S-08).
    model_config = ConfigDict(extra="forbid")


class RegisterIn(Strict):
    email: Email
    password: Password
    name: Name


class LoginIn(Strict):
    email: Email
    password: Annotated[str, StringConstraints(min_length=1, max_length=PASSWORD_MAX)]


class ForgotIn(Strict):
    email: Email


class ResetIn(Strict):
    token: Annotated[str, StringConstraints(min_length=20, max_length=200)]
    password: Password


class ProfileIn(Strict):
    name: Name | None = None
    timezone: Timezone | None = None


class PasswordChangeIn(Strict):
    current_password: Annotated[str, StringConstraints(max_length=PASSWORD_MAX)] | None = None
    new_password: Password


class DeleteAccountIn(Strict):
    # Пароль — если он задан; иначе пользователь вводит свой email для подтверждения.
    password: Annotated[str, StringConstraints(max_length=PASSWORD_MAX)] | None = None
    confirm_email: Annotated[str, StringConstraints(max_length=254)] | None = None


class MeOut(BaseModel):
    id: uuid.UUID
    email: str
    name: str
    role: str
    timezone: str
    has_password: bool
    google_linked: bool
    onboarding_done: bool
    created_at: datetime


class ProvidersOut(BaseModel):
    google: bool


class MessageOut(BaseModel):
    message: str = Field(description="Текст для пользователя")
