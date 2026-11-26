"""Базовая миграция: расширения PostgreSQL (DATABASE §1).

Revision ID: 0000
Revises:
Create Date: 2026-11-26
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0000"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # citext — email без учёта регистра. gen_random_uuid() встроен в PostgreSQL 13+.
    op.execute("CREATE EXTENSION IF NOT EXISTS citext")


def downgrade() -> None:
    # Расширение не удаляется: его могли создать вручную, и от него могут зависеть данные.
    pass
