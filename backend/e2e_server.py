"""API для браузерных тестов: отдельная база eventspace_e2e, порт 8001, письма в файлы.

Запускается Playwright (frontend/playwright.config.ts). Перед стартом база доводится миграциями
до последней версии и очищается, поэтому каждый прогон начинается с пустой базы.
"""

import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def env_value(key: str) -> str:
    for line in (ROOT.parent / ".env").read_text(encoding="utf-8").splitlines():
        if line.startswith(f"{key}="):
            return line.split("=", 1)[1].strip()
    raise SystemExit(f"В .env нет {key}")


def main() -> None:
    os.environ["DATABASE_URL"] = env_value("E2E_DATABASE_URL")
    os.environ["APP_ENV"] = "test"
    os.environ.setdefault("LOG_LEVEL", "WARNING")
    os.environ.setdefault("APP_URL", "http://localhost:5174")
    os.environ.setdefault("MAIL_OUTBOX_DIR", str(ROOT.parent / "frontend" / "e2e-mail"))
    # Вход через Google в браузерных тестах не проверяется (нужен настоящий Google): выключаем.
    os.environ["GOOGLE_CLIENT_ID"] = ""
    os.environ["GOOGLE_CLIENT_SECRET"] = ""

    from alembic import command
    from alembic.config import Config

    from app import cli

    command.upgrade(Config(str(ROOT / "alembic.ini")), "head")
    if cli.reset_e2e_db() != 0:
        sys.exit(2)

    # Все браузерные тесты идут с одного адреса 127.0.0.1: обычные лимиты сработали бы на тестах.
    # Сами лимиты проверяются в tests/test_auth.py.
    from app import ratelimit

    for limiter in ratelimit.ALL_LIMITERS:
        limiter.limit = 10_000

    import uvicorn

    uvicorn.run("app.main:app", host="127.0.0.1", port=8001, log_level="warning")


if __name__ == "__main__":
    main()
