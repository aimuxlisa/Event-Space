"""Общие зависимости FastAPI: текущий пользователь и сессия (ARCHITECTURE §5.2)."""

from dataclasses import dataclass
from datetime import datetime

from fastapi import Depends, Request, Response
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_db
from app.errors import AppError
from app.modules.auth.models import User, UserSession
from app.modules.auth.service import user_by_session

SESSION_COOKIE = "es_session"


@dataclass
class Auth:
    user: User
    session: UserSession


def set_session_cookie(response: Response, token: str, expires: datetime) -> None:
    response.set_cookie(
        SESSION_COOKIE,
        token,
        expires=expires,
        httponly=True,
        secure=get_settings().cookie_secure,
        samesite="lax",
        path="/",
    )


def clear_session_cookie(response: Response) -> None:
    response.delete_cookie(SESSION_COOKIE, path="/", httponly=True, secure=get_settings().cookie_secure, samesite="lax")


def optional_auth(request: Request, db: Session = Depends(get_db)) -> Auth | None:
    token = request.cookies.get(SESSION_COOKIE)
    if not token or len(token) > 200:
        return None
    found = user_by_session(db, token)
    return Auth(found[0], found[1]) if found else None


def current_auth(auth: Auth | None = Depends(optional_auth)) -> Auth:
    if auth is None:
        raise AppError(401, "unauthorized", "Нужно войти в аккаунт.")
    return auth


def current_user(auth: Auth = Depends(current_auth)) -> User:
    return auth.user


def require_admin(user: User = Depends(current_user)) -> User:
    if user.role != "admin":
        raise AppError(403, "forbidden", "Недостаточно прав.")  # TESTING AC-26
    return user


def client_ip(request: Request) -> str:
    return request.client.host if request.client else "unknown"
