"""Пароли, токены, проверка Origin (SPEC §19)."""

import hashlib
import hmac
import secrets
from collections.abc import Awaitable, Callable

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError
from fastapi import Request, Response
from fastapi.responses import JSONResponse

from app.config import get_settings
from app.errors import error_body

# Argon2id с параметрами по умолчанию argon2-cffi (RFC 9106, низкая память).
_hasher = PasswordHasher()
# Хеш случайного пароля: проверка против него выравнивает время ответа для несуществующего email.
_DUMMY_HASH = _hasher.hash(secrets.token_urlsafe(16))

PASSWORD_MIN = 8
PASSWORD_MAX = 128


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password_hash: str | None, password: str) -> bool:
    """Проверяет пароль за сопоставимое время, даже если хеша нет."""
    try:
        return _hasher.verify(password_hash or _DUMMY_HASH, password) and password_hash is not None
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


def password_needs_rehash(password_hash: str) -> bool:
    return _hasher.check_needs_rehash(password_hash)


def new_token() -> str:
    """32 случайных байта в base64url."""
    return secrets.token_urlsafe(32)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def sign(value: str) -> str:
    key = get_settings().session_secret.encode()
    if not key:
        raise RuntimeError("Не задан SESSION_SECRET")
    mac = hmac.new(key, value.encode(), hashlib.sha256).hexdigest()
    return f"{value}.{mac}"


def unsign(signed: str) -> str | None:
    value, _, mac = signed.rpartition(".")
    if not value or not mac:
        return None
    try:
        expected = sign(value).rpartition(".")[2]
    except RuntimeError:
        return None
    return value if hmac.compare_digest(mac, expected) else None


# ---------------------------------------------------------------- Origin

SAFE_METHODS = frozenset({"GET", "HEAD", "OPTIONS"})
# Запросы от внешних сервисов, у которых нет Origin браузера (добавляются на своих этапах).
ORIGIN_EXEMPT_PREFIXES: tuple[str, ...] = ("/api/billing/webhook/",)


async def origin_guard(request: Request, call_next: Callable[[Request], Awaitable[Response]]) -> Response:
    """Изменяющий запрос принимается только со своего сайта (защита от CSRF, SPEC §19).

    Cookie SameSite=Lax уже не отправляется с чужих сайтов на POST, это вторая линия защиты.
    """
    path = request.url.path
    if request.method in SAFE_METHODS or not path.startswith("/api/") or path.startswith(ORIGIN_EXEMPT_PREFIXES):
        return await call_next(request)
    allowed = get_settings().app_origin
    origin = request.headers.get("origin")
    if origin is None:
        referer = request.headers.get("referer", "")
        origin = referer[: len(allowed)] if referer.startswith(allowed + "/") or referer == allowed else None
    if origin != allowed:
        return JSONResponse(error_body("bad_origin", "Запрос отклонён: неизвестный источник."), status_code=403)
    return await call_next(request)
