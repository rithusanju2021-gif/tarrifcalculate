"""Event-loop-safe async minimum-interval throttler for OSM / OSRM usage policies (fixes AUD-026)."""

from __future__ import annotations

import asyncio
import time


class AsyncHostThrottler:
    def __init__(self, min_interval_seconds: float = 1.1) -> None:
        self.min_interval_seconds = max(0.0, min_interval_seconds)
        self._last_call: dict[str, float] = {}
        self._locks: dict[tuple[int, str], asyncio.Lock] = {}

    def _lock_for(self, key: str) -> asyncio.Lock:
        loop_id = id(asyncio.get_running_loop())
        lock_key = (loop_id, key)
        if lock_key not in self._locks:
            # Keep map bounded if many short-lived loops run (e.g. pytest)
            if len(self._locks) > 32:
                self._locks.clear()
            self._locks[lock_key] = asyncio.Lock()
        return self._locks[lock_key]

    async def wait(self, key: str) -> None:
        if self.min_interval_seconds <= 0:
            return
        async with self._lock_for(key):
            now = time.monotonic()
            last = self._last_call.get(key)
            if last is not None:
                elapsed = now - last
                remaining = self.min_interval_seconds - elapsed
                if remaining > 0:
                    await asyncio.sleep(remaining)
            self._last_call[key] = time.monotonic()
