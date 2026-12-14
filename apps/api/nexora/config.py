"""Settings for the Nexora AI API, read from environment variables. Part A: Advait.

Every key and secret comes from the environment: the Vercel project settings
when deployed, and apps/api/.env.local on a laptop (`vercel env pull
apps/api/.env.local`). Nothing secret is written in code. The variables are
listed in .env.example and in docs/Nexora_AI_Tech_Stack.md, section 3.5.

Use get_settings() everywhere; build Settings.from_env({...}) in tests.
"""

from __future__ import annotations

import os
from collections.abc import Mapping
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv

API_DIR = Path(__file__).resolve().parent.parent

# Fixed public addresses, not secrets.
AI_GATEWAY_BASE_URL = "https://ai-gateway.vercel.sh/v1"
DEFAULT_BAYANAT_BASE_URL = "https://bayanat.ae"
# Used when LLM_API_KEY is set and LLM_BASE_URL / LLM_MODEL are not: Groq's free plan.
DEFAULT_LLM_BASE_URL = "https://api.groq.com/openai/v1"
DEFAULT_DIRECT_MODEL = "openai/gpt-oss-20b"


def _first(env: Mapping[str, str], *names: str) -> str:
    """Return the first non-empty value among the given variable names."""
    for name in names:
        value = (env.get(name) or "").strip()
        if value:
            return value
    return ""


def _flag(env: Mapping[str, str], name: str) -> bool:
    """A switch is on only when the variable is exactly "1"."""
    return _first(env, name) == "1"


@dataclass(frozen=True)
class Settings:
    """All runtime settings. Secret fields are left out of repr() so they never reach a log."""

    ai_gateway_api_key: str = field(default="", repr=False)
    llm_model: str = ""
    llm_api_key: str = field(default="", repr=False)
    llm_base_url: str = DEFAULT_LLM_BASE_URL
    bayanat_base_url: str = DEFAULT_BAYANAT_BASE_URL
    bayanat_api_key: str = field(default="", repr=False)
    hf_api_token: str = field(default="", repr=False)
    news_api_key: str = field(default="", repr=False)
    database_url: str = field(default="", repr=False)
    goal_encryption_key: str = field(default="", repr=False)
    upstash_redis_rest_url: str = ""
    upstash_redis_rest_token: str = field(default="", repr=False)
    use_stubs: bool = False
    enable_fallback_sources: bool = False

    @classmethod
    def from_env(cls, env: Mapping[str, str]) -> Settings:
        return cls(
            ai_gateway_api_key=_first(env, "AI_GATEWAY_API_KEY"),
            llm_model=_first(env, "LLM_MODEL"),
            llm_api_key=_first(env, "LLM_API_KEY"),
            llm_base_url=_first(env, "LLM_BASE_URL") or DEFAULT_LLM_BASE_URL,
            bayanat_base_url=_first(env, "BAYANAT_BASE_URL") or DEFAULT_BAYANAT_BASE_URL,
            bayanat_api_key=_first(env, "BAYANAT_API_KEY"),
            hf_api_token=_first(env, "HF_API_TOKEN"),
            news_api_key=_first(env, "NEWS_API_KEY"),
            database_url=_first(env, "DATABASE_URL"),
            goal_encryption_key=_first(env, "GOAL_ENCRYPTION_KEY"),
            # The Upstash integration on Vercel may name these KV_REST_API_*.
            upstash_redis_rest_url=_first(env, "UPSTASH_REDIS_REST_URL", "KV_REST_API_URL"),
            upstash_redis_rest_token=_first(env, "UPSTASH_REDIS_REST_TOKEN", "KV_REST_API_TOKEN"),
            use_stubs=_flag(env, "USE_STUBS"),
            enable_fallback_sources=_flag(env, "ENABLE_FALLBACK_SOURCES"),
        )

    @property
    def llm_enabled(self) -> bool:
        """False when no model key is set: llm.py then returns placeholder text."""
        return bool(self.llm_api_key or self.ai_gateway_api_key)

    @property
    def use_memory_store(self) -> bool:
        """True when DATABASE_URL is empty: in-memory store and checkpointer, no Postgres."""
        return not self.database_url


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Read the settings once per process.

    Local .env files fill in only variables that are not already set, so the
    real environment (Vercel, CI, your shell) always wins.
    """
    for env_file in (API_DIR / ".env.local", API_DIR / ".env"):
        load_dotenv(env_file, override=False)
    return Settings.from_env(os.environ)
