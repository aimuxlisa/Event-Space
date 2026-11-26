"""Логика учётных записей: регистрация, вход, сессии, сброс пароля, профиль (SPEC §19)."""

import logging
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import get_settings
from app.errors import AppError
from app.integrations.mailer import Mail, get_mailer
from app.modules.auth.models import OAuthAccount, PasswordResetToken, User, UserSession
from app.security import hash_password, hash_token, new_token, password_needs_rehash, verify_password

log = logging.getLogger("eventspace.auth")

RESET_TTL = timedelta(minutes=30)
INVALID_CREDENTIALS = AppError(401, "invalid_credentials", "Неверный email или пароль.")


def now() -> datetime:
    return datetime.now(UTC)


@dataclass(frozen=True)
class NewSession:
    token: str
    expires_at: datetime


# ---------------------------------------------------------------- сессии


def create_session(db: Session, user: User, user_agent: str | None) -> NewSession:
    token = new_token()
    expires = now() + timedelta(days=get_settings().session_days)
    db.add(UserSession(user_id=user.id, token_hash=hash_token(token), user_agent=(user_agent or "")[:300], expires_at=expires))
    db.flush()
    return NewSession(token, expires)


def user_by_session(db: Session, token: str) -> tuple[User, UserSession] | None:
    row = db.execute(
        select(User, UserSession)
        .join(UserSession, UserSession.user_id == User.id)
        .where(
            UserSession.token_hash == hash_token(token),
            UserSession.revoked_at.is_(None),
            UserSession.expires_at > now(),
            User.deleted_at.is_(None),
        )
    ).first()
    return (row[0], row[1]) if row else None


def revoke_session(db: Session, token: str) -> None:
    db.execute(update(UserSession).where(UserSession.token_hash == hash_token(token), UserSession.revoked_at.is_(None)).values(revoked_at=now()))


def revoke_all_sessions(db: Session, user_id: uuid.UUID, except_session_id: uuid.UUID | None = None) -> int:
    stmt = update(UserSession).where(UserSession.user_id == user_id, UserSession.revoked_at.is_(None))
    if except_session_id is not None:
        stmt = stmt.where(UserSession.id != except_session_id)
    return db.execute(stmt.values(revoked_at=now())).rowcount or 0


# ---------------------------------------------------------------- регистрация и вход


def find_user_by_email(db: Session, email: str) -> User | None:
    return db.scalar(select(User).where(User.email == email, User.deleted_at.is_(None)))


def register(db: Session, email: str, password: str, name: str) -> User:
    if find_user_by_email(db, email) is not None:
        raise AppError(409, "email_taken", "Аккаунт с таким email уже есть. Войдите или восстановите пароль.", {"email": "Email уже используется"})
    user = User(email=email, password_hash=hash_password(password), name=name)
    db.add(user)
    try:
        db.flush()
    except IntegrityError as e:  # одновременная регистрация того же email
        db.rollback()
        raise AppError(409, "email_taken", "Аккаунт с таким email уже есть.", {"email": "Email уже используется"}) from e
    return user


def authenticate(db: Session, email: str, password: str) -> User:
    """Одинаковый ответ на неверный email и неверный пароль (SPEC §19)."""
    user = find_user_by_email(db, email)
    if not verify_password(user.password_hash if user else None, password) or user is None:
        raise INVALID_CREDENTIALS
    assert user.password_hash is not None
    if password_needs_rehash(user.password_hash):
        user.password_hash = hash_password(password)
    return user


def has_google(db: Session, user_id: uuid.UUID) -> bool:
    return db.scalar(select(OAuthAccount.id).where(OAuthAccount.user_id == user_id, OAuthAccount.provider == "google")) is not None


# ---------------------------------------------------------------- Google


@dataclass(frozen=True)
class GoogleLogin:
    user: User
    created: bool
    password_dropped: bool


def login_with_google(db: Session, subject: str, email: str, email_verified: bool, name: str) -> GoogleLogin:
    """Правила связывания SPEC §19.

    1. Уже связанный Google-аккаунт — вход.
    2. Почта в Google не подтверждена — отказ (иначе можно занять чужой email).
    3. Есть аккаунт с этим email — связываем. Если у него пароль, а почта не подтверждена,
       пароль сбрасывается и сессии отзываются: его мог задать посторонний до владельца почты.
    4. Иначе создаём аккаунт.
    """
    link = db.scalar(select(OAuthAccount).where(OAuthAccount.provider == "google", OAuthAccount.subject == subject))
    if link is not None:
        user = db.get(User, link.user_id)
        if user is None or user.deleted_at is not None:
            raise AppError(403, "account_unavailable", "Аккаунт недоступен.")
        return GoogleLogin(user, created=False, password_dropped=False)

    if not email_verified:
        raise AppError(403, "google_email_unverified", "Почта в аккаунте Google не подтверждена. Подтвердите её в Google или войдите по паролю.")

    t = now()
    user = find_user_by_email(db, email)
    created = dropped = False
    if user is None:
        user = User(email=email, name=name[:80] or "Пользователь", email_verified_at=t)
        db.add(user)
        db.flush()
        created = True
    else:
        if has_google(db, user.id):
            raise AppError(409, "google_already_linked", "К этому аккаунту уже привязан другой Google-аккаунт.")
        if user.password_hash is not None and user.email_verified_at is None:
            user.password_hash = None
            revoke_all_sessions(db, user.id)
            dropped = True
            log.warning("Google-вход: сброшен неподтверждённый пароль user_id=%s", user.id)
        user.email_verified_at = user.email_verified_at or t
    db.add(OAuthAccount(user_id=user.id, provider="google", subject=subject, email=email))
    db.flush()
    return GoogleLogin(user, created=created, password_dropped=dropped)


# ---------------------------------------------------------------- сброс пароля


def request_password_reset(db: Session, email: str) -> None:
    """Всегда завершается одинаково: не раскрывает, есть ли такой аккаунт."""
    user = find_user_by_email(db, email)
    if user is None:
        return
    token = new_token()
    db.add(PasswordResetToken(user_id=user.id, token_hash=hash_token(token), expires_at=now() + RESET_TTL))
    db.flush()
    link = f"{get_settings().app_url}/reset?token={token}"
    text = (
        f"Здравствуйте, {user.name}!\n\n"
        "Кто-то запросил сброс пароля для вашего аккаунта EventSpace. Чтобы задать новый пароль, откройте ссылку "
        f"(она действует 30 минут и сработает один раз):\n\n{link}\n\n"
        "Если это были не вы, просто проигнорируйте письмо — пароль не изменится."
    )
    try:
        get_mailer().send(Mail(to=user.email, subject="Сброс пароля EventSpace", text=text))
    except Exception:
        # Пользователь получит тот же ответ; ошибка видна в журнале.
        log.exception("Не удалось отправить письмо сброса пароля")


def reset_password(db: Session, token: str, new_password: str) -> User:
    row = db.scalar(
        select(PasswordResetToken).where(PasswordResetToken.token_hash == hash_token(token)).with_for_update()
    )
    if row is None or row.used_at is not None or row.expires_at <= now():
        raise AppError(400, "reset_token_invalid", "Ссылка недействительна или устарела. Запросите сброс пароля ещё раз.")
    user = db.get(User, row.user_id)
    if user is None or user.deleted_at is not None:
        raise AppError(400, "reset_token_invalid", "Ссылка недействительна или устарела. Запросите сброс пароля ещё раз.")
    t = now()
    row.used_at = t
    # Все остальные ссылки сброса этого пользователя тоже перестают действовать.
    db.execute(
        update(PasswordResetToken)
        .where(PasswordResetToken.user_id == user.id, PasswordResetToken.used_at.is_(None))
        .values(used_at=t)
    )
    user.password_hash = hash_password(new_password)
    # Владение почтой подтверждено ссылкой из письма.
    user.email_verified_at = user.email_verified_at or t
    revoke_all_sessions(db, user.id)
    return user


# ---------------------------------------------------------------- профиль


def change_password(db: Session, user: User, current: str | None, new: str, keep_session_id: uuid.UUID) -> None:
    if user.password_hash is not None and not verify_password(user.password_hash, current or ""):
        raise AppError(400, "wrong_password", "Текущий пароль указан неверно.", {"current_password": "Неверный пароль"})
    user.password_hash = hash_password(new)
    revoke_all_sessions(db, user.id, except_session_id=keep_session_id)


def delete_account(db: Session, user: User, password: str | None, confirm_email: str | None) -> None:
    if user.password_hash is not None:
        if not verify_password(user.password_hash, password or ""):
            raise AppError(400, "wrong_password", "Пароль указан неверно.", {"password": "Неверный пароль"})
    elif (confirm_email or "").strip().lower() != user.email.lower():
        raise AppError(400, "confirm_mismatch", "Введите email вашего аккаунта для подтверждения.", {"confirm_email": "Email не совпадает"})
    # Связанные сессии, токены и связи с Google удаляются каскадно.
    # Когда появятся платежи (этап 14), их записи будут обезличиваться, а не удаляться (DATABASE §7).
    db.delete(user)
    db.flush()
