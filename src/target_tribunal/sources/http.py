"""Shared HTTP client: polite, retried and cached on disk."""

from __future__ import annotations

import time
from typing import Any
from urllib.parse import urlparse

import httpx

from ..cache import DiskCache

USER_AGENT = "target-tribunal/0.1 (research prototype; +https://github.com/sakajoesaka/target-tribunal)"
RETRYABLE = (429, 500, 502, 503, 504)


class SourceError(RuntimeError):
    """A database request failed; the message names the host so failures are diagnosable."""


class Http:
    def __init__(self, cache: DiskCache | None = None):
        self.cache = cache
        self.client = httpx.Client(
            timeout=httpx.Timeout(20.0, connect=8.0),
            headers={"User-Agent": USER_AGENT, "Accept": "application/json"},
            follow_redirects=True,
        )

    def get_json(self, url: str, params: dict[str, Any] | None = None) -> Any:
        return self._request("GET", url, params=params)

    def post_json(self, url: str, body: dict[str, Any]) -> Any:
        return self._request("POST", url, json=body)

    def _request(self, method: str, url: str, **kw) -> Any:
        key = DiskCache.key(method, url, kw)
        if self.cache and (hit := self.cache.get(key)) is not None:
            return hit
        host = urlparse(url).netloc
        timeouts = 0
        for attempt in range(4):
            try:
                r = self.client.request(method, url, **kw)
            except httpx.TimeoutException as e:
                timeouts += 1
                if timeouts >= 2:  # a host that hangs twice is not coming back soon
                    raise SourceError(f"{host} timed out") from e
                continue
            except httpx.TransportError as e:
                if attempt == 3:
                    raise SourceError(f"{host} unreachable: {type(e).__name__}") from e
                time.sleep(2**attempt)
                continue
            if r.status_code in RETRYABLE and attempt < 3:
                time.sleep(2**attempt)
                continue
            if r.status_code >= 400:  # permanent (e.g. 403 blocked): don't retry
                raise SourceError(f"{host} returned HTTP {r.status_code}")
            data = r.json()
            if self.cache:
                self.cache.set(key, data)
            return data
        raise SourceError(f"{host} kept failing")
