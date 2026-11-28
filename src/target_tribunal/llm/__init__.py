from __future__ import annotations

from ..cache import DiskCache
from ..config import Settings
from .base import LLM


def get_llm(settings: Settings, provider: str | None = None, use_cache: bool = True) -> LLM:
    provider = (provider or settings.provider).lower()
    cache = DiskCache(settings.cache_dir, "llm") if use_cache else None

    if provider == "mock":
        from .mock import MockLLM

        return MockLLM(model="mock", cache=None)

    if provider == "gemini":
        if not settings.gemini_api_key:
            raise SystemExit(
                "GEMINI_API_KEY is not set. Get a free key at https://aistudio.google.com/apikey "
                "and put it in .env, or run with --provider mock to test offline."
            )
        from .gemini import GeminiLLM

        return GeminiLLM(
            api_key=settings.gemini_api_key,
            model=settings.model,
            fallbacks=settings.fallback_models,
            timeout_seconds=settings.llm_timeout_seconds,
            cache=cache,
            min_gap_seconds=settings.min_seconds_between_llm_calls,
        )

    # Future: "claude" -> an AnthropicLLM subclass implementing _complete().
    raise SystemExit(f"Unknown provider {provider!r}. Options: gemini, mock")


__all__ = ["LLM", "get_llm"]
