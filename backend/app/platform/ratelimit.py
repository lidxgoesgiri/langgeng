"""Per-IP token buckets.

shortcut: buckets live in process memory, so each serverless instance limits on its own; move to
a shared store (Redis) if the API ever runs on many instances at once.
"""

import threading
import time
from dataclasses import dataclass

from starlette.requests import Request

from app.platform.apperr import RATE_LIMITED, AppError
from app.platform.config import get_settings

_MAX_KEYS = 10_000


@dataclass
class _Bucket:
    tokens: float
    updated: float


class RateLimiter:
    def __init__(self, capacity: int, per_seconds: float):
        self.capacity = capacity
        self.rate = capacity / per_seconds
        self._buckets: dict[str, _Bucket] = {}
        self._lock = threading.Lock()

    def check(self, key: str) -> float:
        """Take one token; return 0 when allowed, else seconds until the next token."""
        now = time.monotonic()
        with self._lock:
            if len(self._buckets) > _MAX_KEYS:
                self._buckets.clear()
            b = self._buckets.get(key) or _Bucket(float(self.capacity), now)
            b.tokens = min(self.capacity, b.tokens + (now - b.updated) * self.rate)
            b.updated = now
            self._buckets[key] = b
            if b.tokens >= 1:
                b.tokens -= 1
                return 0.0
            return (1 - b.tokens) / self.rate


def client_ip(request: Request) -> str:
    # Behind Vercel the platform sets x-forwarded-for; elsewhere it is client-controlled.
    if get_settings().hosted:
        forwarded = request.headers.get("x-forwarded-for", "")
        if forwarded:
            return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


ANALYSIS = RateLimiter(capacity=60, per_seconds=60)
# Claude calls only: cache hits and template answers never take an EXPLAIN token.
EXPLAIN = RateLimiter(capacity=20, per_seconds=60)


def enforce(limiter: RateLimiter, request: Request) -> None:
    wait = limiter.check(client_ip(request))
    if wait > 0:
        seconds = max(1, int(wait + 0.999))
        raise AppError(
            RATE_LIMITED,
            f"Too many requests. Try again in {seconds} seconds.",
            status=429,
            details=[{"retry_after_seconds": seconds}],
            headers={"Retry-After": str(seconds)},
        )
