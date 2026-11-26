"""Настройки из переменных окружения и файла C:\\dev\\eventspace\\.env (ARCHITECTURE §10)."""

from functools import lru_cache
from pathlib import Path
from typing import Literal
from urllib.parse import urlsplit

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

REPO_ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=REPO_ROOT / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_env: Literal["development", "test", "production"] = "development"
    # Адрес, с которого пользователь открывает сайт. По нему проверяется Origin и строятся ссылки в письмах.
    app_url: str = "http://localhost:5173"
    app_version: str = "0.1.0"

    database_url: str = Field(min_length=1)
    test_database_url: str | None = None

    # Подпись служебных cookie (OAuth state). Обязателен вне тестов; в .env задаётся случайной строкой.
    session_secret: str = Field(default="", repr=False)
    session_days: int = 30

    google_client_id: str = ""
    google_client_secret: str = Field(default="", repr=False)

    # smtp://user:pass@host:587 (STARTTLS) или smtps://user:pass@host:465. Пусто — письма пишутся в журнал.
    smtp_url: str = Field(default="", repr=False)
    mail_from: str = "EventSpace <no-reply@eventspace.local>"
    # Только для разработки и браузерных тестов: письма сохраняются файлами в эту папку.
    mail_outbox_dir: str = ""

    log_level: str = "INFO"

    @property
    def is_production(self) -> bool:
        return self.app_env == "production"

    @property
    def app_origin(self) -> str:
        parts = urlsplit(self.app_url)
        return f"{parts.scheme}://{parts.netloc}"

    @property
    def cookie_secure(self) -> bool:
        return urlsplit(self.app_url).scheme == "https"

    @property
    def google_enabled(self) -> bool:
        return bool(self.google_client_id and self.google_client_secret)


@lru_cache
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]  # значения берутся из окружения
