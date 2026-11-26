"""Тесты работают только с базой eventspace_test (TESTING §2).

Перед сессией база доводится миграциями до последней версии. Каждый тест выполняется
внутри транзакции, которая откатывается: данные между тестами не переносятся.
"""

import os
from collections.abc import Iterator

import pytest
from alembic import command
from alembic.config import Config
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import Connection, create_engine
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session

from app.config import REPO_ROOT, get_settings

BACKEND_DIR = REPO_ROOT / "backend"


def _test_url() -> str:
    url = get_settings().test_database_url
    if not url:
        pytest.exit("Не задан TEST_DATABASE_URL в .env — тесты не запускаются на рабочей базе.", returncode=2)
    if not url.rsplit("/", 1)[-1].split("?")[0].endswith("_test"):
        pytest.exit("TEST_DATABASE_URL должен указывать на базу с суффиксом _test.", returncode=2)
    return url


@pytest.fixture(scope="session", autouse=True)
def _test_environment() -> Iterator[None]:
    url = _test_url()
    os.environ["APP_ENV"] = "test"
    os.environ["DATABASE_URL"] = url
    get_settings.cache_clear()
    cfg = Config(str(BACKEND_DIR / "alembic.ini"))
    cfg.cmd_opts = type("Opts", (), {"x": [f"db_url={url}"]})()  # type: ignore[assignment]
    command.upgrade(cfg, "head")
    yield
    get_settings.cache_clear()


@pytest.fixture(scope="session")
def engine(_test_environment: None) -> Iterator[Engine]:
    eng = create_engine(_test_url())
    yield eng
    eng.dispose()


@pytest.fixture
def connection(engine: Engine) -> Iterator[Connection]:
    conn = engine.connect()
    trans = conn.begin()
    try:
        yield conn
    finally:
        trans.rollback()
        conn.close()


@pytest.fixture
def db(connection: Connection) -> Iterator[Session]:
    # Коммиты кода приложения превращаются в точки сохранения внутри внешней транзакции.
    session = Session(bind=connection, join_transaction_mode="create_savepoint", expire_on_commit=False)
    try:
        yield session
    finally:
        session.close()


def origin_headers() -> dict[str, str]:
    """Браузер сайта всегда отправляет Origin; без него изменяющие запросы отклоняются (SPEC §19)."""
    return {"Origin": get_settings().app_origin}


def make_client(app: FastAPI, **kwargs: object) -> TestClient:
    return TestClient(app, headers=origin_headers(), **kwargs)  # type: ignore[arg-type]


@pytest.fixture(autouse=True)
def _isolate_globals() -> Iterator[None]:
    """Счётчики лимитов, подменённая почта и обмен кода Google не переходят между тестами."""
    from app import ratelimit
    from app.integrations import google_oauth, mailer

    ratelimit.reset_all()
    yield
    ratelimit.reset_all()
    mailer.set_mailer(None)
    google_oauth.set_exchanger(None)


@pytest.fixture
def client(db: Session) -> Iterator[TestClient]:
    from app.db import get_db
    from app.main import create_app

    app = create_app()
    app.dependency_overrides[get_db] = lambda: db
    with make_client(app, raise_server_exceptions=False) as c:
        yield c
