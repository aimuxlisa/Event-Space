"""Отправка писем. Без SMTP_URL письмо пишется в журнал (режим разработки, SPEC §20)."""

import json
import logging
import smtplib
import ssl
import time
from dataclasses import asdict, dataclass
from pathlib import Path
from email.message import EmailMessage
from typing import Protocol
from urllib.parse import unquote, urlsplit

from app.config import get_settings

log = logging.getLogger("eventspace.mail")


@dataclass(frozen=True)
class Mail:
    to: str
    subject: str
    text: str


class Mailer(Protocol):
    def send(self, mail: Mail) -> None: ...


class LogMailer:
    """Не отправляет письмо, а выводит его в журнал API — для разработки без почтового сервера."""

    def send(self, mail: Mail) -> None:
        log.warning("Письмо НЕ отправлено (SMTP_URL не задан). Кому: %s. Тема: %s\n%s", mail.to, mail.subject, mail.text)


class SmtpMailer:
    def __init__(self, url: str, sender: str) -> None:
        self.url = urlsplit(url)
        self.sender = sender

    def send(self, mail: Mail) -> None:
        msg = EmailMessage()
        msg["From"] = self.sender
        msg["To"] = mail.to
        msg["Subject"] = mail.subject
        msg.set_content(mail.text)
        host = self.url.hostname or "localhost"
        ctx = ssl.create_default_context()
        if self.url.scheme == "smtps":
            server: smtplib.SMTP = smtplib.SMTP_SSL(host, self.url.port or 465, context=ctx, timeout=15)
        else:
            server = smtplib.SMTP(host, self.url.port or 587, timeout=15)
            server.starttls(context=ctx)
        with server:
            if self.url.username:
                server.login(unquote(self.url.username), unquote(self.url.password or ""))
            server.send_message(msg)


class FileMailer:
    """Сохраняет письмо JSON-файлом. Нужен браузерным тестам, чтобы открыть ссылку из письма."""

    def __init__(self, directory: str) -> None:
        self.dir = Path(directory)

    def send(self, mail: Mail) -> None:
        self.dir.mkdir(parents=True, exist_ok=True)
        name = f"{time.time_ns()}.json"
        (self.dir / name).write_text(json.dumps(asdict(mail), ensure_ascii=False), encoding="utf-8")


_override: Mailer | None = None


def get_mailer() -> Mailer:
    if _override is not None:
        return _override
    s = get_settings()
    if s.mail_outbox_dir and not s.is_production:
        return FileMailer(s.mail_outbox_dir)
    return SmtpMailer(s.smtp_url, s.mail_from) if s.smtp_url else LogMailer()


def set_mailer(mailer: Mailer | None) -> None:
    """Подмена почты в тестах."""
    global _override
    _override = mailer
