"""Все модели в одном месте, чтобы Alembic видел их при сравнении схемы."""

from app.modules.auth.models import OAuthAccount, PasswordResetToken, User, UserSession

__all__ = ["OAuthAccount", "PasswordResetToken", "User", "UserSession"]
