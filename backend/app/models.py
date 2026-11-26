"""Все модели в одном месте, чтобы Alembic видел их при сравнении схемы."""

from app.modules.auth.models import OAuthAccount, PasswordResetToken, User, UserSession
from app.modules.projects.models import Favorite, Project, ProjectVersion

__all__ = ["Favorite", "OAuthAccount", "PasswordResetToken", "Project", "ProjectVersion", "User", "UserSession"]
