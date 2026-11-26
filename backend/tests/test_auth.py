"""Регистрация, вход, сессии, Origin, лимиты, сброс пароля, профиль (AC-01, S-02…S-08)."""

import re
from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.config import get_settings
from app.deps import SESSION_COOKIE
from app.integrations import mailer
from app.integrations.mailer import Mail
from app.modules.auth import service
from app.modules.auth.models import PasswordResetToken, User, UserSession

PASSWORD = "очень-надёжный-1"


class Outbox:
    def __init__(self) -> None:
        self.mails: list[Mail] = []

    def send(self, mail: Mail) -> None:
        self.mails.append(mail)

    def last_token(self) -> str:
        m = re.search(r"/reset\?token=([\w-]+)", self.mails[-1].text)
        assert m, self.mails[-1].text
        return m.group(1)


@pytest.fixture
def outbox() -> Outbox:
    box = Outbox()
    mailer.set_mailer(box)
    return box


def register(client: TestClient, email: str = "anna@example.com", password: str = PASSWORD, name: str = "Анна") -> dict:
    res = client.post("/api/auth/register", json={"email": email, "password": password, "name": name})
    assert res.status_code == 201, res.text
    return res.json()


# ---------------------------------------------------------------- регистрация и вход


def test_register_creates_session_and_returns_profile(client: TestClient, db: Session) -> None:
    me = register(client, email="  Anna@Example.COM ")
    assert me["email"] == "anna@example.com"
    assert me["name"] == "Анна"
    assert me["role"] == "user" and me["has_password"] and not me["google_linked"]
    assert client.get("/api/me").json()["id"] == me["id"]
    user = db.scalar(select(User).where(User.email == "anna@example.com"))
    assert user is not None and user.password_hash and user.password_hash.startswith("$argon2id$")
    assert PASSWORD not in user.password_hash


def test_session_cookie_flags_and_hashed_storage(client: TestClient, db: Session) -> None:
    res = client.post("/api/auth/register", json={"email": "b@example.com", "password": PASSWORD, "name": "Б"})
    cookie = res.headers["set-cookie"]
    assert cookie.startswith(f"{SESSION_COOKIE}=")
    assert "HttpOnly" in cookie and "SameSite=lax" in cookie and "Path=/" in cookie
    token = res.cookies[SESSION_COOKIE]
    stored = db.scalars(select(UserSession.token_hash)).all()
    assert token not in stored and len(stored) == 1 and len(stored[0]) == 64


def test_secure_cookie_on_https(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(get_settings(), "app_url", "https://eventspace.example")
    res = client.post(
        "/api/auth/register",
        json={"email": "s@example.com", "password": PASSWORD, "name": "С"},
        headers={"Origin": "https://eventspace.example"},
    )
    assert res.status_code == 201
    assert "Secure" in res.headers["set-cookie"]


def test_register_duplicate_email(client: TestClient) -> None:
    register(client)
    res = client.post("/api/auth/register", json={"email": "ANNA@example.com", "password": PASSWORD, "name": "Другая"})
    assert res.status_code == 409
    assert res.json()["error"]["code"] == "email_taken"


@pytest.mark.parametrize(
    ("payload", "field"),
    [
        ({"email": "не-почта", "password": PASSWORD, "name": "А"}, "email"),
        ({"email": "a@example.com", "password": "short", "name": "А"}, "password"),
        ({"email": "a@example.com", "password": "x" * 129, "name": "А"}, "password"),
        ({"email": "a@example.com", "password": PASSWORD, "name": "   "}, "name"),
        ({"email": "a@example.com", "password": PASSWORD, "name": "А" * 81}, "name"),
    ],
)
def test_register_validation(client: TestClient, payload: dict, field: str) -> None:
    res = client.post("/api/auth/register", json=payload)
    assert res.status_code == 422
    assert field in res.json()["error"]["fields"]


def test_register_rejects_role_field(client: TestClient) -> None:
    """Массовое присвоение: нельзя стать администратором через запрос (S-08)."""
    res = client.post("/api/auth/register", json={"email": "x@example.com", "password": PASSWORD, "name": "Х", "role": "admin"})
    assert res.status_code == 422
    assert "role" in res.json()["error"]["fields"]


def test_login_same_answer_for_unknown_email_and_wrong_password(client: TestClient) -> None:
    register(client)
    client.post("/api/auth/logout")
    wrong_pw = client.post("/api/auth/login", json={"email": "anna@example.com", "password": "неверный-пароль"})
    no_user = client.post("/api/auth/login", json={"email": "nobody@example.com", "password": "неверный-пароль"})
    assert wrong_pw.status_code == no_user.status_code == 401
    assert wrong_pw.json() == no_user.json()
    assert SESSION_COOKIE not in wrong_pw.cookies


def test_login_and_logout(client: TestClient, db: Session) -> None:
    register(client)
    client.post("/api/auth/logout")
    assert client.get("/api/me").status_code == 401
    res = client.post("/api/auth/login", json={"email": "Anna@example.com", "password": PASSWORD})
    assert res.status_code == 200
    token = res.cookies[SESSION_COOKIE]
    assert client.get("/api/me").status_code == 200
    out = client.post("/api/auth/logout")
    assert out.status_code == 204
    assert client.get("/api/me").status_code == 401
    # Старый токен не работает, даже если его сохранить.
    client.cookies.set(SESSION_COOKIE, token)
    assert client.get("/api/me").status_code == 401
    assert db.scalar(select(func.count()).select_from(UserSession).where(UserSession.revoked_at.is_(None))) == 0


def test_expired_session_rejected(client: TestClient, db: Session) -> None:
    register(client)
    db.execute(update(UserSession).values(expires_at=service.now() - timedelta(seconds=1)))
    assert client.get("/api/me").status_code == 401


def test_session_endpoint_for_guest(client: TestClient) -> None:
    res = client.get("/api/auth/session")
    assert res.status_code == 200 and res.json() is None


# ---------------------------------------------------------------- Origin и лимиты


@pytest.mark.parametrize("headers", [{}, {"Origin": "https://evil.example"}, {"Origin": "null"}])
def test_mutating_request_needs_own_origin(client: TestClient, headers: dict) -> None:
    client.headers.pop("Origin", None)
    res = client.post("/api/auth/login", json={"email": "a@example.com", "password": "x"}, headers=headers)
    assert res.status_code == 403
    assert res.json()["error"]["code"] == "bad_origin"
    assert res.headers["X-Request-ID"]


def test_referer_from_own_site_is_accepted(client: TestClient) -> None:
    client.headers.pop("Origin", None)
    res = client.post(
        "/api/auth/login",
        json={"email": "a@example.com", "password": "x"},
        headers={"Referer": f"{get_settings().app_url}/login"},
    )
    assert res.status_code == 401


def test_get_requests_do_not_need_origin(client: TestClient) -> None:
    client.headers.pop("Origin", None)
    assert client.get("/api/health").status_code == 200


def test_login_rate_limited(client: TestClient) -> None:
    for _ in range(10):
        assert client.post("/api/auth/login", json={"email": "a@example.com", "password": "x"}).status_code == 401
    res = client.post("/api/auth/login", json={"email": "a@example.com", "password": "x"})
    assert res.status_code == 429
    assert int(res.headers["Retry-After"]) > 0
    assert "Повторите через" in res.json()["error"]["message"]
    # Другой аккаунт с того же адреса ещё не заблокирован.
    assert client.post("/api/auth/login", json={"email": "b@example.com", "password": "x"}).status_code == 401


def test_rate_limiter_window_slides() -> None:
    from app.ratelimit import RateLimited, RateLimiter

    t = [0.0]
    rl = RateLimiter("t", 2, 60, clock=lambda: t[0])
    rl.hit("k")
    rl.hit("k")
    with pytest.raises(RateLimited):
        rl.hit("k")
    t[0] = 61
    rl.hit("k")


# ---------------------------------------------------------------- сброс пароля


def test_forgot_password_same_answer_and_sends_mail(client: TestClient, outbox: Outbox) -> None:
    register(client)
    known = client.post("/api/auth/password/forgot", json={"email": "anna@example.com"})
    unknown = client.post("/api/auth/password/forgot", json={"email": "nobody@example.com"})
    assert known.status_code == unknown.status_code == 200
    assert known.json() == unknown.json()
    assert len(outbox.mails) == 1
    mail = outbox.mails[0]
    assert mail.to == "anna@example.com"
    assert f"{get_settings().app_url}/reset?token=" in mail.text


def test_reset_password_flow(client: TestClient, outbox: Outbox, db: Session) -> None:
    register(client)
    client.post("/api/auth/password/forgot", json={"email": "anna@example.com"})
    token = outbox.last_token()
    assert token not in db.scalars(select(PasswordResetToken.token_hash)).all()

    res = client.post("/api/auth/password/reset", json={"token": token, "password": "новый-пароль-2"})
    assert res.status_code == 200
    # Сессия, открытая до сброса, отозвана.
    assert client.get("/api/me").status_code == 401
    assert client.post("/api/auth/login", json={"email": "anna@example.com", "password": PASSWORD}).status_code == 401
    assert client.post("/api/auth/login", json={"email": "anna@example.com", "password": "новый-пароль-2"}).status_code == 200
    # Ссылка одноразовая.
    again = client.post("/api/auth/password/reset", json={"token": token, "password": "третий-пароль-3"})
    assert again.status_code == 400 and again.json()["error"]["code"] == "reset_token_invalid"


def test_reset_token_expires(client: TestClient, outbox: Outbox, db: Session) -> None:
    register(client)
    client.post("/api/auth/password/forgot", json={"email": "anna@example.com"})
    token = outbox.last_token()
    db.execute(update(PasswordResetToken).values(expires_at=service.now() - timedelta(seconds=1)))
    res = client.post("/api/auth/password/reset", json={"token": token, "password": "новый-пароль-2"})
    assert res.status_code == 400


def test_new_reset_invalidates_older_links_after_use(client: TestClient, outbox: Outbox) -> None:
    register(client)
    client.post("/api/auth/password/forgot", json={"email": "anna@example.com"})
    first = outbox.last_token()
    client.post("/api/auth/password/forgot", json={"email": "anna@example.com"})
    second = outbox.last_token()
    assert client.post("/api/auth/password/reset", json={"token": second, "password": "новый-пароль-2"}).status_code == 200
    assert client.post("/api/auth/password/reset", json={"token": first, "password": "ещё-пароль-3"}).status_code == 400


def test_forgot_rate_limited_per_email(client: TestClient, outbox: Outbox) -> None:
    register(client)
    for _ in range(3):
        assert client.post("/api/auth/password/forgot", json={"email": "anna@example.com"}).status_code == 200
    assert client.post("/api/auth/password/forgot", json={"email": "anna@example.com"}).status_code == 429
    assert len(outbox.mails) == 3


def test_mail_failure_does_not_reveal_anything(client: TestClient) -> None:
    class Broken:
        def send(self, mail: Mail) -> None:
            raise OSError("smtp down")

    mailer.set_mailer(Broken())
    register(client)
    res = client.post("/api/auth/password/forgot", json={"email": "anna@example.com"})
    assert res.status_code == 200


# ---------------------------------------------------------------- профиль


def test_update_profile(client: TestClient) -> None:
    register(client)
    res = client.patch("/api/me", json={"name": "  Анна   Петрова ", "timezone": "Europe/Moscow"})
    assert res.status_code == 200
    assert res.json()["name"] == "Анна Петрова"
    assert res.json()["timezone"] == "Europe/Moscow"
    bad = client.patch("/api/me", json={"timezone": "Mars/Base"})
    assert bad.status_code == 422 and "timezone" in bad.json()["error"]["fields"]
    assert client.patch("/api/me", json={"role": "admin"}).status_code == 422


def test_profile_requires_login(client: TestClient) -> None:
    assert client.patch("/api/me", json={"name": "Х"}).status_code == 401


def test_change_password_keeps_current_session_and_revokes_others(client: TestClient, db: Session) -> None:
    register(client)
    other = service.create_session(db, db.scalar(select(User)), "другой браузер")  # type: ignore[arg-type]
    wrong = client.post("/api/me/password", json={"current_password": "не тот", "new_password": "новый-пароль-2"})
    assert wrong.status_code == 400 and "current_password" in wrong.json()["error"]["fields"]
    ok = client.post("/api/me/password", json={"current_password": PASSWORD, "new_password": "новый-пароль-2"})
    assert ok.status_code == 204
    assert client.get("/api/me").status_code == 200
    assert service.user_by_session(db, other.token) is None


def test_delete_account(client: TestClient, db: Session) -> None:
    me = register(client)
    wrong = client.request("DELETE", "/api/me", json={"password": "не тот"})
    assert wrong.status_code == 400
    ok = client.request("DELETE", "/api/me", json={"password": PASSWORD})
    assert ok.status_code == 204
    assert client.get("/api/me").status_code == 401
    assert db.get(User, me["id"]) is None
    assert db.scalar(select(func.count()).select_from(UserSession)) == 0


def test_invalid_email_message_is_specific(client: TestClient) -> None:
    res = client.post("/api/auth/register", json={"email": "anna@localhost", "password": PASSWORD, "name": "А"})
    assert res.status_code == 422
    assert res.json()["error"]["fields"]["email"] == "Введите email в формате name@example.com."
