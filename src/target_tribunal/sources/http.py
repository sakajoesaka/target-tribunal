"""Shared HTTP client: polite, retried and cached on disk."""

from __future__ import annotations

import time
from typing import Any

import httpx

from ..cache import DiskCache

USER_AGENT = "target-tribunal/0.1 (research prototype)"


class Http:
    def __init__(self, cache: DiskCache | None = None, timeout: float = 30.0):
        self.cache = cache
        self.client = httpx.Client(timeout=timeout, headers={"User-Agent": USER_AGENT}, follow_redirects=True)

    def get_json(self, url: str, params: dict[str, Any] | None = None) -> Any:
        return self._request("GET", url, params=params)

    def post_json(self, url: str, body: dict[str, Any]) -> Any:
        return self._request("POST", url, json=body)

    def _request(self, method: str, url: str, **kw) -> Any:
        key = DiskCache.key(method, url, kw)
        if self.cache and (hit := self.cache.get(key)) is not None:
            return hit
        for attempt in range(4):
            try:
                r = self.client.request(method, url, **kw)
                if r.status_code in (429, 500, 502, 503, 504):
                    raise httpx.HTTPStatusError("retryable", request=r.request, response=r)
                r.raise_for_status()
                data = r.json()
                break
            except (httpx.TransportError, httpx.HTTPStatusError):
                if attempt == 3:
                    raise
                time.sleep(2**attempt)
        if self.cache:
            self.cache.set(key, data)
        return data
