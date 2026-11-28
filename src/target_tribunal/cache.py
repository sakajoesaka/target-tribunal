"""A tiny JSON-on-disk cache.

Used for both database responses and LLM outputs, so re-running a case costs
no API quota and gives identical results (handy while iterating on prompts
further down the pipeline).
"""

from __future__ import annotations

import hashlib
import json
import time
from pathlib import Path
from typing import Any


class DiskCache:
    def __init__(self, root: Path, namespace: str, ttl_hours: float | None = None):
        self.dir = root / namespace
        self.dir.mkdir(parents=True, exist_ok=True)
        self.ttl_seconds = None if ttl_hours is None else ttl_hours * 3600

    @staticmethod
    def key(*parts: Any) -> str:
        blob = json.dumps(parts, sort_keys=True, default=str)
        return hashlib.sha256(blob.encode()).hexdigest()[:32]

    def get(self, key: str) -> Any | None:
        path = self.dir / f"{key}.json"
        if not path.exists():
            return None
        if self.ttl_seconds is not None and time.time() - path.stat().st_mtime > self.ttl_seconds:
            return None
        return json.loads(path.read_text())

    def set(self, key: str, value: Any) -> None:
        (self.dir / f"{key}.json").write_text(json.dumps(value, indent=1, default=str))
