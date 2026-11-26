"""Маршруты /api/auth/* и /api/me (ARCHITECTURE §5.1)."""

import json
import time
from urllib.parse import urlencode

from fastapi import APIRouter, Depends, Request, Response, status
from fastapi.responses import RedirectResponse
from sqlalchemy.orm import Session

from app import ratelimit
from app.config import get_settings
from app.db import get_db
from app.deps import SESSION_COOKIE, Auth, clear_session_cookie, client_ip, current_auth, optional_auth, set_session_cookie
from app.errors import AppError
from app.integrations import google_oauth
from app.modules.auth import schemas, service
from app.modules.auth.models import User
from app.security import sign, unsign

router = APIRouter(tags=["аккаунт"])

OAUTH_COOKIE = "es_oauth"
OAUTH_TTL = 10 * 60


def me_out(db: Session, user: User) -> schemas.MeOut:
    return schemas.MeOut(
        id=user.id,
        email=user.email,
        name=user.name,
        role=user.role,
        timezone=user.timezone,
        has_password=user.password_hash is not None,
        google_linked=service.has_google(db, user.id),
        onboarding_done=user.onboarding_done,
        created_at=user.created_at,
    )


def _start_session(db: Session, response: Response, user: User, request: Request) -> None:
    sess = service.create_session(db, user, request.headers.get("user-agent"))
    db.commit()
    set_session_cookie(response, sess.token, sess.expires_at)


@router.get("/auth/providers", response_model=schemas.ProvidersOut)
def providers() -> schemas.ProvidersOut:
    return schemas.ProvidersOut(google=get_settings().google_enabled)


@router.post("/auth/register", response_model=schemas.MeOut, status_code=status.HTTP_201_CREATED)
def register(body: schemas.RegisterIn, request: Request, response: Response, db: Session = Depends(get_db)) -> schemas.MeOut:
    ratelimit.REGISTER_PER_IP.hit(client_ip(request))
    user = service.register(db, body.email, body.password, body.name)
    _start_session(db, response, user, request)
    return me_out(db, user)


@router.post("/auth/login", response_model=schemas.MeOut)
def login(body: schemas.LoginIn, request: Request, response: Response, db: Session = Depends(get_db)) -> schemas.MeOut:
    ip = client_ip(request)
    ratelimit.LOGIN_PER_IP.hit(ip)
    ratelimit.LOGIN_PER_ACCOUNT.hit(f"{body.email}|{ip}")
    user = service.authenticate(db, body.email, body.password)
    _start_session(db, response, user, request)
    return me_out(db, user)


@router.post("/auth/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(request: Request, response: Response, db: Session = Depends(get_db)) -> None:
    token = request.cookies.get(SESSION_COOKIE)
    if token:
        service.revoke_session(db, token)
        db.commit()
    clear_session_cookie(response)


@router.post("/auth/password/forgot", response_model=schemas.MessageOut)
def forgot(body: schemas.ForgotIn, request: Request, db: Session = Depends(get_db)) -> schemas.MessageOut:
    ratelimit.RESET_PER_IP.hit(client_ip(request))
    ratelimit.RESET_PER_EMAIL.hit(body.email)
    service.request_password_reset(db, body.email)
    db.commit()
    return schemas.MessageOut(message="Если аккаунт с таким email существует, мы отправили на него ссылку для сброса пароля.")


@router.post("/auth/password/reset", response_model=schemas.MessageOut)
def reset(body: schemas.ResetIn, request: Request, db: Session = Depends(get_db)) -> schemas.MessageOut:
    ratelimit.RESET_PER_IP.hit(client_ip(request))
    service.reset_password(db, body.token, body.password)
    db.commit()
    return schemas.MessageOut(message="Пароль изменён. Войдите с новым паролем.")


# ---------------------------------------------------------------- Google


def _safe_next(value: str | None) -> str:
    """Только внутренний путь сайта — защита от перенаправления на чужой сайт."""
    if value and value.startswith("/") and not value.startswith("//") and "\\" not in value and len(value) <= 300:
        return value
    return "/projects"


def _login_error(code: str) -> RedirectResponse:
    resp = RedirectResponse(f"{get_settings().app_url}/login?{urlencode({'error': code})}", status_code=302)
    resp.delete_cookie(OAUTH_COOKIE, path="/api/auth/google")
    return resp


@router.get("/auth/google/start")
def google_start(next: str | None = None) -> RedirectResponse:
    s = get_settings()
    if not s.google_enabled:
        return _login_error("google_not_configured")
    req = google_oauth.build_auth_request()
    payload = json.dumps(
        {"s": req.state, "n": req.nonce, "v": req.code_verifier, "next": _safe_next(next), "t": int(time.time())},
        separators=(",", ":"),
    )
    resp = RedirectResponse(req.url, status_code=302)
    resp.set_cookie(
        OAUTH_COOKIE,
        sign(payload),
        max_age=OAUTH_TTL,
        httponly=True,
        secure=s.cookie_secure,
        samesite="lax",
        path="/api/auth/google",
    )
    return resp


@router.get("/auth/google/callback")
def google_callback(
    request: Request,
    state: str | None = None,
    code: str | None = None,
    error: str | None = None,
    db: Session = Depends(get_db),
) -> RedirectResponse:
    raw = unsign(request.cookies.get(OAUTH_COOKIE, ""))
    try:
        saved = json.loads(raw) if raw else None
    except ValueError:
        saved = None
    if error:
        return _login_error("google_cancelled")
    if not saved or not state or not code or saved.get("s") != state or time.time() - saved.get("t", 0) > OAUTH_TTL:
        return _login_error("google_state")
    try:
        claims = google_oauth.get_exchanger()(code, saved["v"])
        ident = google_oauth.identity_from_claims(claims, saved["n"])
        result = service.login_with_google(db, ident.subject, ident.email, ident.email_verified, ident.name)
    except AppError as e:
        db.rollback()
        return _login_error(e.code)
    sess = service.create_session(db, result.user, request.headers.get("user-agent"))
    db.commit()
    resp = RedirectResponse(f"{get_settings().app_url}{_safe_next(saved.get('next'))}", status_code=302)
    resp.delete_cookie(OAUTH_COOKIE, path="/api/auth/google")
    set_session_cookie(resp, sess.token, sess.expires_at)
    return resp


# ---------------------------------------------------------------- профиль


@router.get("/me", response_model=schemas.MeOut)
def get_me(auth: Auth = Depends(current_auth), db: Session = Depends(get_db)) -> schemas.MeOut:
    return me_out(db, auth.user)


@router.get("/auth/session", response_model=schemas.MeOut | None)
def get_session(auth: Auth | None = Depends(optional_auth), db: Session = Depends(get_db)) -> schemas.MeOut | None:
    """Как /me, но без ошибки для гостя: сайт узнаёт, вошёл ли пользователь, без 401 в консоли."""
    return me_out(db, auth.user) if auth else None


@router.patch("/me", response_model=schemas.MeOut)
def update_me(body: schemas.ProfileIn, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)) -> schemas.MeOut:
    user = auth.user
    if body.name is not None:
        user.name = body.name
    if body.timezone is not None:
        user.timezone = body.timezone
    db.commit()
    return me_out(db, user)


@router.post("/me/password", status_code=status.HTTP_204_NO_CONTENT)
def change_password(body: schemas.PasswordChangeIn, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)) -> None:
    ratelimit.PASSWORD_CHANGE_PER_USER.hit(str(auth.user.id))
    service.change_password(db, auth.user, body.current_password, body.new_password, keep_session_id=auth.session.id)
    db.commit()


@router.delete("/me", status_code=status.HTTP_204_NO_CONTENT)
def delete_me(body: schemas.DeleteAccountIn, response: Response, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)) -> None:
    ratelimit.PASSWORD_CHANGE_PER_USER.hit(str(auth.user.id))
    service.delete_account(db, auth.user, body.password, body.confirm_email)
    db.commit()
    clear_session_cookie(response)
