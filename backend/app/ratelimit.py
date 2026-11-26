"""Ограничение частоты запросов в памяти процесса (ARCHITECTURE §13: один сервер, без Redis).

Скользящее окно: храним время последних попыток по ключу. После перезапуска счётчики обнуляются —
это допустимо для одного процесса API.
"""

import math
import threading
import time
from collections import deque
from collections.abc import Callable

from app.errors import AppError


class RateLimiter:
    def __init__(self, name: str, limit: int, window_seconds: float, clock: Callable[[], float] = time.monotonic) -> None:
        self.name = name
        self.limit = limit
        self.window = window_seconds
        self._clock = clock
        self._hits: dict[str, deque[float]] = {}
        self._lock = threading.Lock()

    def hit(self, key: str) -> None:
        """Засчитывает попытку или бросает 429 с Retry-After."""
        now = self._clock()
        with self._lock:
            q = self._hits.setdefault(key, deque())
            while q and q[0] <= now - self.window:
                q.popleft()
            if len(q) >= self.limit:
                retry = max(1, math.ceil(q[0] + self.window - now))
                minutes = math.ceil(retry / 60)
                raise RateLimited(retry, f"Слишком много попыток. Повторите через {minutes} мин.")
            q.append(now)
            if len(self._hits) > 50_000:  # защита от роста памяти при переборе ключей
                self._hits = {k: v for k, v in self._hits.items() if v and v[-1] > now - self.window}

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


class RateLimited(AppError):
    def __init__(self, retry_after: int, message: str) -> None:
        super().__init__(429, "too_many_requests", message)
        self.retry_after = retry_after
        self.headers = {"Retry-After": str(retry_after)}


# Лимиты SPEC §19. Значения — рабочее предложение; меняются здесь.
LOGIN_PER_ACCOUNT = RateLimiter("login:account", 10, 15 * 60)
LOGIN_PER_IP = RateLimiter("login:ip", 50, 15 * 60)
REGISTER_PER_IP = RateLimiter("register:ip", 10, 60 * 60)
RESET_PER_EMAIL = RateLimiter("reset:email", 3, 60 * 60)
RESET_PER_IP = RateLimiter("reset:ip", 10, 60 * 60)
PASSWORD_CHANGE_PER_USER = RateLimiter("password:user", 10, 15 * 60)

ALL_LIMITERS = (LOGIN_PER_ACCOUNT, LOGIN_PER_IP, REGISTER_PER_IP, RESET_PER_EMAIL, RESET_PER_IP, PASSWORD_CHANGE_PER_USER)


def reset_all() -> None:
    for limiter in ALL_LIMITERS:
        limiter.reset()
