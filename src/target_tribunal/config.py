"""Settings, read from environment variables (and a local .env file)."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

load_dotenv()


@dataclass(frozen=True)
class Settings:
    provider: str  # "gemini" | "mock"  (later: "claude")
    model: str
    fallback_models: list[str]
    llm_timeout_seconds: float
    gemini_api_key: str | None
    cache_dir: Path
    runs_dir: Path
    min_seconds_between_llm_calls: float
    http_cache_ttl_hours: float

    @classmethod
    def from_env(cls) -> "Settings":
        return cls(
            provider=os.getenv("TRIBUNAL_PROVIDER", "gemini").lower(),
            # Lite models are fast and reliable on the free tier; bigger Flash models
            # are often overloaded. Run `tribunal models` to see what your key can use.
            model=os.getenv("TRIBUNAL_MODEL", "gemini-3.5-flash-lite"),
            fallback_models=[m.strip() for m in os.getenv(
                "TRIBUNAL_FALLBACK_MODELS", "gemini-3.1-flash-lite,gemini-3.8-flash").split(",") if m.strip()],
            llm_timeout_seconds=float(os.getenv("TRIBUNAL_LLM_TIMEOUT", "90")),
            gemini_api_key=os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY"),
            # On Vercel only /tmp is writable (and it is per-instance, not permanent).
            cache_dir=Path(os.getenv("TRIBUNAL_CACHE_DIR", "/tmp/tribunal-cache" if os.getenv("VERCEL") else ".cache")),
            runs_dir=Path(os.getenv("TRIBUNAL_RUNS_DIR", "/tmp/tribunal-runs" if os.getenv("VERCEL") else "runs")),
            # Small stagger between call starts. Rate-limit errors are retried
            # with the server's suggested delay, so this only has to stop a
            # burst of concurrent agents hitting the quota at the same instant.
            min_seconds_between_llm_calls=float(os.getenv("TRIBUNAL_MIN_CALL_GAP", "0.6")),
            http_cache_ttl_hours=float(os.getenv("TRIBUNAL_HTTP_CACHE_TTL_HOURS", "168")),
        )
