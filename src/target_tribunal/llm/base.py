"""Provider-agnostic LLM interface.

Every agent talks to the model through `LLM.complete`, which takes a system
prompt, a user prompt and a Pydantic schema, and returns a validated instance
of that schema. Swapping Gemini for Claude means writing one new subclass;
no agent code changes.
"""

from __future__ import annotations

import threading
import time
from abc import ABC, abstractmethod
from typing import TypeVar

from pydantic import BaseModel

from ..cache import DiskCache

T = TypeVar("T", bound=BaseModel)


class LLM(ABC):
    name: str = "base"

    def __init__(self, model: str, cache: DiskCache | None = None, min_gap_seconds: float = 0.0):
        self.model = model
        self.cache = cache
        self.min_gap_seconds = min_gap_seconds
        self._last_call = 0.0
        self.calls_made = 0
        self.cache_hits = 0
        # agents can run concurrently, so pacing and counters need guarding
        self._lock = threading.Lock()

    def complete(self, system: str, prompt: str, schema: type[T], temperature: float = 0.4) -> T:
        key = DiskCache.key(self.name, self.model, system, prompt, schema.__name__, temperature)
        if self.cache and (hit := self.cache.get(key)) is not None:
            with self._lock:
                self.cache_hits += 1
            return schema.model_validate(hit)

        # Space out the *starts* of calls without holding the lock across the
        # request itself, so concurrent agents overlap instead of queueing.
        with self._lock:
            wait = self.min_gap_seconds - (time.monotonic() - self._last_call)
            self._last_call = time.monotonic() + max(0.0, wait)
        if wait > 0:
            time.sleep(wait)

        result = self._complete(system, prompt, schema, temperature)
        with self._lock:
            self.calls_made += 1

        if self.cache:
            self.cache.set(key, result.model_dump())
        return result

    @abstractmethod
    def _complete(self, system: str, prompt: str, schema: type[T], temperature: float) -> T: ...
