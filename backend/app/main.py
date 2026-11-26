"""Точка входа API. Запуск: uvicorn app.main:app --reload (из папки backend)."""

import logging
import secrets
import time
from collections.abc import Awaitable, Callable

from fastapi import APIRouter, Depends, FastAPI, Request, Response
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_db
from app.errors import register_error_handlers
from app.modules.auth.router import router as auth_router
from app.modules.projects.router import router as projects_router
from app.security import origin_guard

log = logging.getLogger("eventspace.request")


def create_app() -> FastAPI:
    settings = get_settings()
    logging.basicConfig(level=settings.log_level, format="%(asctime)s %(levelname)s %(name)s %(message)s")

    app = FastAPI(
        title="EventSpace API",
        version=settings.app_version,
        # Документация API нужна при разработке; в production не публикуется.
        docs_url=None if settings.is_production else "/api/docs",
        redoc_url=None,
        openapi_url=None if settings.is_production else "/api/openapi.json",
    )
    register_error_handlers(app)
    # Последний добавленный middleware выполняется первым: origin_guard добавлен раньше,
    # поэтому работает внутри request_context, и отказ 403 тоже получает X-Request-ID.
    app.middleware("http")(origin_guard)

    @app.middleware("http")
    async def request_context(request: Request, call_next: Callable[[Request], Awaitable[Response]]) -> Response:
        request_id = request.headers.get("X-Request-ID") or secrets.token_hex(8)
        request.state.request_id = request_id[:64]
        started = time.perf_counter()
        response = await call_next(request)
        response.headers["X-Request-ID"] = request.state.request_id
        response.headers["X-Content-Type-Options"] = "nosniff"
        log.info(
            "%s %s %s %.1fms request_id=%s",
            request.method,
            request.url.path,
            response.status_code,
            (time.perf_counter() - started) * 1000,
            request.state.request_id,
        )
        return response

    app.include_router(build_api_router(), prefix="/api")
    app.include_router(auth_router, prefix="/api")
    app.include_router(projects_router, prefix="/api")
    return app


def build_api_router() -> APIRouter:
    router = APIRouter()

    @router.get("/health", tags=["служебное"])
    def health(db: Session = Depends(get_db)) -> JSONResponse:
        version = get_settings().app_version
        try:
            db.execute(text("SELECT 1"))
        except Exception:
            logging.getLogger("eventspace.health").warning("База данных недоступна", exc_info=True)
            return JSONResponse({"status": "degraded", "database": "unavailable", "version": version}, status_code=503)
        return JSONResponse({"status": "ok", "database": "ok", "version": version})

    return router


app = create_app()
