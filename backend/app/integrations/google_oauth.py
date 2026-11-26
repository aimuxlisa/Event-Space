"""Вход через Google: OpenID Connect, код авторизации + PKCE (SPEC §19).

id_token получаем напрямую от токен-эндпоинта Google по TLS. По OpenID Connect Core 1.0 §3.1.3.7 п.6
в этом случае проверка TLS-сервера заменяет проверку подписи токена; обязательные проверки
iss, aud, exp и nonce выполняются ниже.
"""

import base64
import hashlib
import json
import secrets
import time
from dataclasses import dataclass
from typing import Any, Protocol
from urllib.parse import urlencode

import httpx2 as httpx

from app.config import get_settings
from app.errors import AppError

AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token"
ISSUERS = {"https://accounts.google.com", "accounts.google.com"}


@dataclass(frozen=True)
class GoogleIdentity:
    subject: str
    email: str
    email_verified: bool
    name: str


@dataclass(frozen=True)
class AuthRequest:
    url: str
    state: str
    nonce: str
    code_verifier: str


def redirect_uri() -> str:
    return f"{get_settings().app_url}/api/auth/google/callback"


def build_auth_request() -> AuthRequest:
    s = get_settings()
    state = secrets.token_urlsafe(24)
    nonce = secrets.token_urlsafe(24)
    verifier = secrets.token_urlsafe(64)
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
    query = urlencode(
        {
            "client_id": s.google_client_id,
            "redirect_uri": redirect_uri(),
            "response_type": "code",
            "scope": "openid email profile",
            "state": state,
            "nonce": nonce,
            "code_challenge": challenge,
            "code_challenge_method": "S256",
            "prompt": "select_account",
        }
    )
    return AuthRequest(f"{AUTH_ENDPOINT}?{query}", state, nonce, verifier)


def _decode_jwt_payload(token: str) -> dict[str, Any]:
    try:
        payload = token.split(".")[1]
        payload += "=" * (-len(payload) % 4)
        data = json.loads(base64.urlsafe_b64decode(payload))
    except (IndexError, ValueError) as e:
        raise AppError(400, "google_failed", "Google вернул некорректный ответ.") from e
    if not isinstance(data, dict):
        raise AppError(400, "google_failed", "Google вернул некорректный ответ.")
    return data


def identity_from_claims(claims: dict[str, Any], expected_nonce: str, now: float | None = None) -> GoogleIdentity:
    s = get_settings()
    t = time.time() if now is None else now
    aud = claims.get("aud")
    aud_ok = aud == s.google_client_id or (isinstance(aud, list) and s.google_client_id in aud)
    if claims.get("iss") not in ISSUERS or not aud_ok:
        raise AppError(400, "google_failed", "Ответ Google не предназначен для этого сайта.")
    if not isinstance(claims.get("exp"), (int, float)) or claims["exp"] < t - 60:
        raise AppError(400, "google_failed", "Ответ Google устарел. Попробуйте войти ещё раз.")
    # Сравнение байтов: compare_digest для строк падает на не-ASCII символах.
    if not secrets.compare_digest(str(claims.get("nonce", "")).encode(), expected_nonce.encode()):
        raise AppError(400, "google_failed", "Ответ Google не прошёл проверку. Попробуйте ещё раз.")
    sub, email = claims.get("sub"), claims.get("email")
    if not isinstance(sub, str) or not sub or not isinstance(email, str) or "@" not in email:
        raise AppError(400, "google_failed", "Google не передал email.")
    verified = claims.get("email_verified") in (True, "true")
    name = str(claims.get("name") or email.split("@")[0])[:80].strip() or "Пользователь"
    return GoogleIdentity(subject=sub, email=email.strip().lower(), email_verified=verified, name=name)


class CodeExchanger(Protocol):
    def __call__(self, code: str, code_verifier: str) -> dict[str, Any]: ...


def exchange_code(code: str, code_verifier: str) -> dict[str, Any]:
    """Обменивает код на токены и возвращает содержимое id_token."""
    s = get_settings()
    try:
        res = httpx.post(
            TOKEN_ENDPOINT,
            data={
                "code": code,
                "client_id": s.google_client_id,
                "client_secret": s.google_client_secret,
                "redirect_uri": redirect_uri(),
                "grant_type": "authorization_code",
                "code_verifier": code_verifier,
            },
            timeout=15,
        )
    except httpx.HTTPError as e:
        raise AppError(502, "google_unavailable", "Google сейчас недоступен. Попробуйте позже.") from e
    if res.status_code != 200:
        raise AppError(400, "google_failed", "Google не подтвердил вход. Попробуйте ещё раз.")
    id_token = res.json().get("id_token")
    if not isinstance(id_token, str):
        raise AppError(400, "google_failed", "Google вернул некорректный ответ.")
    return _decode_jwt_payload(id_token)


_exchanger: CodeExchanger = exchange_code


def get_exchanger() -> CodeExchanger:
    return _exchanger


def set_exchanger(fn: CodeExchanger | None) -> None:
    """Подмена обмена кода в тестах."""
    global _exchanger
    _exchanger = fn or exchange_code
