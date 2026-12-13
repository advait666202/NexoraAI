"""Per-client rate limit for the advisor chat. Part A: Advait.

A sliding window in this process's memory: each client may send ``limit`` questions in any
``window_seconds``. On Vercel each function instance keeps its own window, so the real
limit across instances can be higher; a shared limit would use Upstash Redis
(UPSTASH_REDIS_REST_URL), which is configured but not wired here yet.
"""

from __future__ import annotations

import math
import threading
import time
from collections import OrderedDict, deque
from collections.abc import Callable

ASSISTANT_LIMIT = 10
ASSISTANT_WINDOW_SECONDS = 60.0
MAX_TRACKED_CLIENTS = 10_000


class SlidingWindowLimiter:
    """Allow ``limit`` hits per key in any ``window_seconds``."""

    def __init__(
        self,
        limit: int = ASSISTANT_LIMIT,
        window_seconds: float = ASSISTANT_WINDOW_SECONDS,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        if limit < 1 or window_seconds <= 0:
            raise ValueError("limit must be 1 or more and window_seconds above 0")
        self.limit = limit
        self.window_seconds = window_seconds
        self._clock = clock
        self._lock = threading.Lock()
        self._hits: OrderedDict[str, deque[float]] = OrderedDict()

    def hit(self, key: str) -> int | None:
        """Record one request. None if allowed, else whole seconds until the next is allowed."""
        now = self._clock()
        with self._lock:
            hits = self._hits.pop(key, None) or deque()
            while hits and now - hits[0] >= self.window_seconds:
                hits.popleft()
            if len(hits) >= self.limit:
                self._hits[key] = hits
                return max(1, math.ceil(self.window_seconds - (now - hits[0])))
            hits.append(now)
            self._hits[key] = hits
            while len(self._hits) > MAX_TRACKED_CLIENTS:
                self._hits.popitem(last=False)
            return None

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


def client_key(forwarded_for: str | None, real_ip: str | None, peer: str | None) -> str:
    """Who is asking: the first X-Forwarded-For address (set by Vercel's proxy), else
    X-Real-IP, else the socket peer."""
    if forwarded_for:
        first = forwarded_for.split(",")[0].strip()
        if first:
            return first
    if real_ip and real_ip.strip():
        return real_ip.strip()
    return peer or "unknown"
