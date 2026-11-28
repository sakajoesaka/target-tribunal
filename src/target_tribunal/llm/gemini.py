"""Google Gemini (AI Studio) provider.

Free-tier reality: the bigger Flash models are often overloaded (503/504 or
multi-minute queues), while the "lite" models answer in about a second. So every
call has a hard timeout, and if a model is overloaded we fall back to the next
model in the list instead of hanging.
"""

from __future__ import annotations

import re
import time

import httpx
from google import genai
from google.genai import errors, types

from .base import LLM, T

OVERLOADED = (500, 502, 503, 504)


class GeminiLLM(LLM):
    name = "gemini"

    def __init__(self, api_key: str, model: str, fallbacks: list[str] | None = None,
                 timeout_seconds: float = 90, max_retries: int = 3, log=print, **kw):
        super().__init__(model, **kw)
        self.client = genai.Client(api_key=api_key, http_options=types.HttpOptions(timeout=int(timeout_seconds * 1000)))
        self.models = list(dict.fromkeys([model, *(fallbacks or [])]))
        self.max_retries = max_retries
        self.log = log

    def _complete(self, system: str, prompt: str, schema: type[T], temperature: float) -> T:
        config = types.GenerateContentConfig(
            system_instruction=system,
            temperature=temperature,
            response_mime_type="application/json",
            response_schema=schema,
        )
        last_error: Exception | None = None
        for model in self.models:
            for attempt in range(self.max_retries + 1):
                try:
                    resp = self.client.models.generate_content(model=model, contents=prompt, config=config)
                    return schema.model_validate_json(resp.text or "")
                except errors.APIError as e:
                    last_error = e
                    if e.code == 429:  # rate limited: wait as instructed, same model
                        if attempt == self.max_retries:
                            break
                        delay = _retry_delay(e, attempt)
                        self.log(f"    rate limited on {model}; waiting {delay:.0f}s")
                        time.sleep(delay)
                    elif e.code in OVERLOADED or e.code == 404:
                        break  # overloaded or unavailable: try the next model
                    else:
                        raise
                except (httpx.TimeoutException, httpx.TransportError) as e:
                    last_error = e
                    break
                except ValueError as e:  # malformed JSON: retry a couple of times
                    last_error = e
                    if attempt >= 2:
                        break
            if model != self.models[-1]:
                self.log(f"    {model} unavailable ({_short(last_error)}); falling back")
        raise RuntimeError(f"All Gemini models failed. Last error: {last_error}")


def _short(e: Exception | None) -> str:
    return f"HTTP {e.code}" if isinstance(e, errors.APIError) else type(e).__name__


def _retry_delay(e: errors.APIError, attempt: int) -> float:
    """Honour the server's suggested retry delay when it gives one (429s usually do)."""
    m = re.search(r"retry in ([\d.]+)s|retryDelay['\"]?:\s*['\"](\d+)s", str(e))
    if m:
        return float(m.group(1) or m.group(2)) + 1
    return min(60.0, 5.0 * 2**attempt)


def list_models(api_key: str) -> list[str]:
    client = genai.Client(api_key=api_key)
    return sorted(
        m.name.removeprefix("models/")
        for m in client.models.list()
        if "generateContent" in (m.supported_actions or [])
    )
