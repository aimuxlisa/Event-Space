"""Вход через Google с подменой ответа Google (AC-02, S-05). Настоящий Google в тестах не вызывается."""

import time
from typing import Any
from urllib.parse import parse_qs, urlsplit

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.deps import SESSION_COOKIE
from app.errors import AppError
from app.integrations import google_oauth
from app.modules.auth.models import OAuthAccount, User

CLIENT_ID = "test-client.apps.googleusercontent.com"


@pytest.fixture(autouse=True)
def google_configured(monkeypatch: pytest.MonkeyPatch) -> None:
    s = get_settings()
    monkeypatch.setattr(s, "google_client_id", CLIENT_ID)
    monkeypatch.setattr(s, "google_client_secret", "test-secret")
    if not s.session_secret:
        monkeypatch.setattr(s, "session_secret", "test-session-secret")


class FakeGoogle:
    """Возвращает claims для id_token; nonce берётся из адреса, на который сайт отправил пользователя."""

    def __init__(self, sub: str = "g-123", email: str = "anna@example.com", verified: bool = True, **extra: Any) -> None:
        self.claims: dict[str, Any] = {
            "iss": "https://accounts.google.com",
            "aud": CLIENT_ID,
            "exp": int(time.time()) + 600,
            "sub": sub,
            "email": email,
            "email_verified": verified,
            "name": "Анна из Google",
            **extra,
        }
        self.nonce = ""
        self.calls: list[tuple[str, str]] = []

    def __call__(self, code: str, code_verifier: str) -> dict[str, Any]:
        self.calls.append((code, code_verifier))
        return {"nonce": self.nonce, **self.claims}


def google_login(client: TestClient, fake: FakeGoogle, next_path: str | None = None, state_override: str | None = None):
    google_oauth.set_exchanger(fake)
    params = {"next": next_path} if next_path else {}
    start = client.get("/api/auth/google/start", params=params, follow_redirects=False)
    assert start.status_code == 302
    q = parse_qs(urlsplit(start.headers["location"]).query)
    assert q["client_id"] == [CLIENT_ID]
    assert q["code_challenge_method"] == ["S256"]
    assert q["redirect_uri"] == [f"{get_settings().app_url}/api/auth/google/callback"]
    fake.nonce = q["nonce"][0]
    state = state_override or q["state"][0]
    # Cookie выставлено на путь /api/auth/google, TestClient отправит его в callback.
    return client.get("/api/auth/google/callback", params={"state": state, "code": "auth-code"}, follow_redirects=False)


def location_error(res) -> str | None:
    q = parse_qs(urlsplit(res.headers["location"]).query)
    return q.get("error", [None])[0]


def test_new_user_created_and_logged_in(client: TestClient, db: Session) -> None:
    fake = FakeGoogle()
    res = google_login(client, fake, next_path="/account")
    assert res.status_code == 302
    assert res.headers["location"] == f"{get_settings().app_url}/account"
    assert SESSION_COOKIE in res.cookies
    me = client.get("/api/me").json()
    assert me["email"] == "anna@example.com" and me["google_linked"] and not me["has_password"]
    assert me["name"] == "Анна из Google"
    # Сайт передал проверочный ключ PKCE при обмене кода.
    assert fake.calls and len(fake.calls[0][1]) >= 43


def test_second_login_finds_same_account(client: TestClient, db: Session) -> None:
    google_login(client, FakeGoogle())
    client.post("/api/auth/logout")
    google_login(client, FakeGoogle(email="renamed@example.com"))
    assert db.scalar(select(User).where(User.email == "anna@example.com")) is not None
    assert len(db.scalars(select(User)).all()) == 1


def test_links_existing_account_and_drops_unverified_password(client: TestClient, db: Session) -> None:
    """Защита от захвата: пароль, заданный до подтверждения почты, сбрасывается (SPEC §19)."""
    reg = client.post("/api/auth/register", json={"email": "anna@example.com", "password": "чужой-пароль-1", "name": "Кто-то"})
    old_token = reg.cookies[SESSION_COOKIE]
    client.cookies.clear()
    google_login(client, FakeGoogle())
    me = client.get("/api/me").json()
    assert me["google_linked"] and not me["has_password"]
    assert client.post("/api/auth/login", json={"email": "anna@example.com", "password": "чужой-пароль-1"}).status_code == 401
    # Сессия, которую открыл тот, кто задал пароль, отозвана.
    client.cookies.clear()
    client.cookies.set(SESSION_COOKIE, old_token)
    assert client.get("/api/me").status_code == 401


def test_links_existing_account_with_verified_email_keeps_password(client: TestClient, db: Session) -> None:
    client.post("/api/auth/register", json={"email": "anna@example.com", "password": "мой-пароль-123", "name": "Анна"})
    user = db.scalar(select(User))
    assert user is not None
    user.email_verified_at = user.created_at  # подтверждена, например, сбросом пароля
    db.commit()
    client.cookies.clear()
    google_login(client, FakeGoogle())
    me = client.get("/api/me").json()
    assert me["google_linked"] and me["has_password"]


def test_unverified_google_email_rejected(client: TestClient, db: Session) -> None:
    res = google_login(client, FakeGoogle(verified=False))
    assert location_error(res) == "google_email_unverified"
    assert SESSION_COOKIE not in res.cookies
    assert db.scalar(select(OAuthAccount)) is None


def test_wrong_state_rejected(client: TestClient) -> None:
    res = google_login(client, FakeGoogle(), state_override="подделка")
    assert location_error(res) == "google_state"
    assert SESSION_COOKIE not in res.cookies


def test_callback_without_start_cookie_rejected(client: TestClient) -> None:
    google_oauth.set_exchanger(FakeGoogle())
    res = client.get("/api/auth/google/callback", params={"state": "s", "code": "c"}, follow_redirects=False)
    assert location_error(res) == "google_state"


def test_tampered_cookie_rejected(client: TestClient) -> None:
    google_oauth.set_exchanger(FakeGoogle())
    client.get("/api/auth/google/start", follow_redirects=False)
    cookie = client.cookies.get("es_oauth", path="/api/auth/google")
    assert cookie
    client.cookies.set("es_oauth", cookie[:-3] + "abc", path="/api/auth/google")
    res = client.get("/api/auth/google/callback", params={"state": "x", "code": "c"}, follow_redirects=False)
    assert location_error(res) == "google_state"


@pytest.mark.parametrize(
    "bad",
    [{"aud": "someone-else"}, {"iss": "https://evil.example"}, {"exp": int(time.time()) - 3600}],
)
def test_bad_id_token_claims_rejected(client: TestClient, bad: dict[str, Any]) -> None:
    res = google_login(client, FakeGoogle(**bad))
    assert location_error(res) == "google_failed"


def test_nonce_mismatch_rejected() -> None:
    claims = {**FakeGoogle().claims, "nonce": "другой"}
    with pytest.raises(AppError):
        google_oauth.identity_from_claims(claims, "ожидаемый")


def test_open_redirect_blocked(client: TestClient) -> None:
    res = google_login(client, FakeGoogle(), next_path="//evil.example/steal")
    assert res.headers["location"] == f"{get_settings().app_url}/projects"


def test_user_cancelled(client: TestClient) -> None:
    res = client.get("/api/auth/google/callback", params={"error": "access_denied"}, follow_redirects=False)
    assert location_error(res) == "google_cancelled"


def test_not_configured(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(get_settings(), "google_client_secret", "")
    assert client.get("/api/auth/providers").json() == {"google": False}
    res = client.get("/api/auth/google/start", follow_redirects=False)
    assert location_error(res) == "google_not_configured"
