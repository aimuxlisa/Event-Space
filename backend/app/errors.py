"""Единый формат ошибок API (ARCHITECTURE §5.1):

    {"error": {"code": "...", "message": "...", "fields": {...}}}

Сообщения — на русском для пользователя. Технические подробности остаются в журнале.
"""

import logging
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

log = logging.getLogger("eventspace.errors")


class AppError(Exception):
    """Ожидаемая ошибка бизнес-логики."""

    def __init__(self, status: int, code: str, message: str, fields: dict[str, str] | None = None) -> None:
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message
        self.fields = fields or {}
        self.headers: dict[str, str] = {}


def error_body(code: str, message: str, fields: dict[str, str] | None = None) -> dict[str, Any]:
    return {"error": {"code": code, "message": message, "fields": fields or {}}}


_HTTP_MESSAGES: dict[int, tuple[str, str]] = {
    400: ("bad_request", "Некорректный запрос."),
    401: ("unauthorized", "Нужно войти в аккаунт."),
    403: ("forbidden", "Недостаточно прав."),
    404: ("not_found", "Не найдено."),
    405: ("method_not_allowed", "Метод не поддерживается."),
    409: ("conflict", "Конфликт данных."),
    413: ("too_large", "Слишком большой запрос."),
    429: ("too_many_requests", "Слишком много запросов. Попробуйте позже."),
}

_VALIDATION_MESSAGES: dict[str, str] = {
    "missing": "Обязательное поле.",
    "string_too_short": "Слишком короткое значение.",
    "string_too_long": "Слишком длинное значение.",
    "greater_than_equal": "Значение слишком маленькое.",
    "less_than_equal": "Значение слишком большое.",
    "greater_than": "Значение слишком маленькое.",
    "less_than": "Значение слишком большое.",
    "int_parsing": "Нужно целое число.",
    "float_parsing": "Нужно число.",
    "bool_parsing": "Нужно «да» или «нет».",
    "json_invalid": "Некорректный JSON.",
}


def _field_name(loc: tuple[Any, ...]) -> str:
    parts = [str(p) for p in loc if p not in ("body", "query", "path", "header", "cookie")]
    return ".".join(parts) or "_"


def register_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def _app_error(_: Request, exc: AppError) -> JSONResponse:
        return JSONResponse(error_body(exc.code, exc.message, exc.fields), status_code=exc.status, headers=exc.headers or None)

    @app.exception_handler(StarletteHTTPException)
    async def _http_error(_: Request, exc: StarletteHTTPException) -> JSONResponse:
        code, message = _HTTP_MESSAGES.get(exc.status_code, ("http_error", "Ошибка запроса."))
        if isinstance(exc.detail, str) and exc.detail and exc.status_code not in _HTTP_MESSAGES:
            message = exc.detail
        return JSONResponse(error_body(code, message), status_code=exc.status_code, headers=getattr(exc, "headers", None))

    @app.exception_handler(RequestValidationError)
    async def _validation_error(_: Request, exc: RequestValidationError) -> JSONResponse:
        fields: dict[str, str] = {}
        for err in exc.errors():
            name = _field_name(tuple(err.get("loc", ())))
            if name.split(".")[-1] == "email" and err.get("type") == "value_error":
                fields.setdefault(name, "Введите email в формате name@example.com.")
                continue
            fields.setdefault(name, _VALIDATION_MESSAGES.get(str(err.get("type")), "Некорректное значение."))
        return JSONResponse(error_body("validation_error", "Проверьте введённые данные.", fields), status_code=422)

    @app.exception_handler(Exception)
    async def _unhandled(request: Request, exc: Exception) -> JSONResponse:
        request_id = getattr(request.state, "request_id", "-")
        log.exception("Необработанная ошибка request_id=%s path=%s", request_id, request.url.path, exc_info=exc)
        return JSONResponse(
            error_body("internal_error", f"Внутренняя ошибка сервера. Код запроса: {request_id}."),
            status_code=500,
        )
