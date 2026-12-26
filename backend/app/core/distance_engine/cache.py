"""Bounded thread-safe in-memory TTL cache with proactive expired-entry sweep (fixes AUD-027)."""

from __future__ import annotations

from collections import OrderedDict
import threading
import time
from typing import Any


class TTLCache:
    def __init__(self, ttl_seconds: int = 86400, max_entries: int = 2000) -> None:
        self.ttl_seconds = ttl_seconds
        self.max_entries = max_entries
        self._store: OrderedDict[str, tuple[float, Any]] = OrderedDict()
        self._lock = threading.Lock()
        self._writes = 0
        self.hits = 0
        self.misses = 0

    def _sweep_expired(self, now: float) -> None:
        expired = [k for k, (exp, _) in self._store.items() if now >= exp]
        for k in expired:
            del self._store[k]

    def get(self, key: str) -> Any | None:
        now = time.monotonic()
        with self._lock:
            entry = self._store.get(key)
            if entry is None:
                self.misses += 1
                return None
            expires_at, value = entry
            if now >= expires_at:
                del self._store[key]
                self.misses += 1
                return None
            self._store.move_to_end(key)
            self.hits += 1
            return value

    def set(self, key: str, value: Any) -> None:
        now = time.monotonic()
        expires_at = now + self.ttl_seconds
        with self._lock:
            self._writes += 1
            if self._writes % 64 == 0:
                self._sweep_expired(now)
            self._store[key] = (expires_at, value)
            self._store.move_to_end(key)
            while len(self._store) > self.max_entries:
                self._store.popitem(last=False)

    def clear(self) -> None:
        with self._lock:
            self._store.clear()
            self.hits = 0
            self.misses = 0
            self._writes = 0

    def stats(self) -> dict[str, int]:
        now = time.monotonic()
        with self._lock:
            self._sweep_expired(now)
            return {
                "entries": len(self._store),
                "max_entries": self.max_entries,
                "ttl_seconds": self.ttl_seconds,
                "hits": self.hits,
                "misses": self.misses,
            }
