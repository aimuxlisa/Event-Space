"""Служебные команды: python -m app.cli <команда>.

reset-e2e-db  — очистить базу браузерных тестов (только база с именем на _e2e).
make-admin    — выдать роль администратора по email (задача 19.1).
"""

import argparse
import sys
from urllib.parse import urlsplit

from sqlalchemy import create_engine, select, text
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import Base


def reset_e2e_db() -> int:
    url = get_settings().database_url
    name = urlsplit(url.replace("postgresql+psycopg", "postgresql")).path.lstrip("/")
    if not name.endswith("_e2e"):
        print(f"Отказ: база «{name}» не похожа на базу браузерных тестов (нужно окончание _e2e).", file=sys.stderr)
        return 2
    import app.models  # noqa: F401  — регистрирует таблицы в Base.metadata

    tables = ", ".join(f'"{t.name}"' for t in Base.metadata.sorted_tables)
    engine = create_engine(url)
    with engine.begin() as conn:
        conn.execute(text(f"TRUNCATE {tables} RESTART IDENTITY CASCADE"))
    engine.dispose()
    print(f"База {name} очищена.")
    return 0


def make_admin(email: str) -> int:
    from app.modules.auth.models import User

    engine = create_engine(get_settings().database_url)
    with Session(engine) as db:
        user = db.scalar(select(User).where(User.email == email.strip().lower(), User.deleted_at.is_(None)))
        if user is None:
            print("Пользователь не найден.", file=sys.stderr)
            return 1
        user.role = "admin"
        db.commit()
    print(f"{email}: роль admin выдана.")
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m app.cli")
    sub = parser.add_subparsers(dest="cmd", required=True)
    sub.add_parser("reset-e2e-db")
    p = sub.add_parser("make-admin")
    p.add_argument("email")
    args = parser.parse_args(argv)
    if args.cmd == "reset-e2e-db":
        return reset_e2e_db()
    return make_admin(args.email)


if __name__ == "__main__":
    raise SystemExit(main())
