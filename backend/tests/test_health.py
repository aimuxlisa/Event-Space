from collections.abc import Iterator

from fastapi import APIRouter, FastAPI
from fastapi.testclient import TestClient
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.db import get_db
from app.errors import AppError
from app.main import create_app
from tests.conftest import make_client


def test_health_ok_with_database(client: TestClient) -> None:
    res = client.get("/api/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["database"] == "ok"
    assert res.headers["X-Request-ID"]
    assert res.headers["X-Content-Type-Options"] == "nosniff"


def test_health_reports_unavailable_database() -> None:
    class BrokenSession:
        def execute(self, *_: object, **__: object) -> None:
            raise ConnectionError("нет связи")

    app = create_app()

    def broken() -> Iterator[BrokenSession]:
        yield BrokenSession()

    app.dependency_overrides[get_db] = broken
    with TestClient(app) as c:
        res = c.get("/api/health")
    assert res.status_code == 503
    assert res.json()["database"] == "unavailable"


def test_tests_use_separate_database(db: Session) -> None:
    name = db.execute(text("select current_database()")).scalar_one()
    assert name.endswith("_test")


def _app_with_test_routes() -> FastAPI:
    app = create_app()
    router = APIRouter()

    class Payload(BaseModel):
        name: str = Field(min_length=1, max_length=10)
        guests: int = Field(ge=1, le=2000)

    @router.post("/echo")
    def echo(p: Payload) -> Payload:
        return p

    @router.get("/conflict")
    def conflict() -> None:
        raise AppError(409, "revision_conflict", "Проект изменён в другой вкладке.")

    @router.get("/boom")
    def boom() -> None:
        raise RuntimeError("секретная подробность")

    app.include_router(router, prefix="/api/_test")
    return app


def test_unknown_route_has_error_envelope(client: TestClient) -> None:
    res = client.get("/api/does-not-exist")
    assert res.status_code == 404
    assert res.json() == {"error": {"code": "not_found", "message": "Не найдено.", "fields": {}}}


def test_validation_error_lists_fields() -> None:
    with make_client(_app_with_test_routes()) as c:
        res = c.post("/api/_test/echo", json={"name": "", "guests": 0})
    assert res.status_code == 422
    err = res.json()["error"]
    assert err["code"] == "validation_error"
    assert set(err["fields"]) == {"name", "guests"}


def test_app_error_keeps_code_and_message() -> None:
    with make_client(_app_with_test_routes()) as c:
        res = c.get("/api/_test/conflict")
    assert res.status_code == 409
    assert res.json()["error"]["code"] == "revision_conflict"


def test_unhandled_error_hides_details() -> None:
    with make_client(_app_with_test_routes(), raise_server_exceptions=False) as c:
        res = c.get("/api/_test/boom", headers={"X-Request-ID": "abc123"})
    assert res.status_code == 500
    err = res.json()["error"]
    assert err["code"] == "internal_error"
    assert "секретная" not in err["message"]
    assert "abc123" in err["message"]
