"""The one LLM client for Nexora AI. Every agent calls complete() from here. Part A: Advait.

Calls go to an OpenAI-compatible endpoint with the openai SDK:

- with LLM_API_KEY, to LLM_BASE_URL (Groq by default) with LLM_MODEL or a default model;
- otherwise, to Vercel AI Gateway with AI_GATEWAY_API_KEY and LLM_MODEL.

With neither key, complete() returns PLACEHOLDER_TEXT and calls no model, so the app, the
tests and stub runs work without a key.

LLMs never do the maths. Use complete() to read, summarise and explain. Never
take a number from its reply and use it in a calculation: every figure comes
from the engine.
"""

from __future__ import annotations

from functools import lru_cache

from openai import OpenAI

from nexora.config import AI_GATEWAY_BASE_URL, DEFAULT_DIRECT_MODEL, get_settings

PLACEHOLDER_TEXT = "[LLM placeholder: no model key is set, so no model was called.]"

# One agent run must finish well inside Vercel's 300-second limit.
REQUEST_TIMEOUT_SECONDS = 60.0
MAX_RETRIES = 2
REASONING_HEADROOM = 400


class LLMConfigError(RuntimeError):
    """AI_GATEWAY_API_KEY is set but LLM_MODEL is not."""


@lru_cache(maxsize=1)
def _client(api_key: str, base_url: str) -> OpenAI:
    return OpenAI(
        api_key=api_key,
        base_url=base_url,
        timeout=REQUEST_TIMEOUT_SECONDS,
        max_retries=MAX_RETRIES,
    )


def complete(
    prompt: str,
    *,
    system: str | None = None,
    temperature: float | None = None,
    max_tokens: int | None = None,
) -> str:
    """Send one prompt and return the reply text.

    Returns PLACEHOLDER_TEXT when no model key is set. temperature and
    max_tokens are sent only when given, because some models reject them.
    """
    settings = get_settings()
    if settings.llm_api_key:
        key, base_url = settings.llm_api_key, settings.llm_base_url
        model = settings.llm_model or DEFAULT_DIRECT_MODEL
    elif settings.ai_gateway_api_key:
        key, base_url = settings.ai_gateway_api_key, AI_GATEWAY_BASE_URL
        model = settings.llm_model
        if not model:
            raise LLMConfigError(
                "AI_GATEWAY_API_KEY is set but LLM_MODEL is empty. "
                "Set LLM_MODEL to a model id from the AI Gateway model list."
            )
    else:
        return PLACEHOLDER_TEXT

    messages = []
    if system:
        messages.append({"role": "system", "content": system})
    messages.append({"role": "user", "content": prompt})

    options: dict[str, float | int | str] = {}
    if temperature is not None:
        options["temperature"] = temperature
    if max_tokens is not None:
        options["max_tokens"] = max_tokens

    if "gpt-oss" in model:
        # These models think before answering, and the thinking counts towards max_tokens.
        options["reasoning_effort"] = "low"
        if "max_tokens" in options:
            options["max_tokens"] += REASONING_HEADROOM

    response = _client(key, base_url).chat.completions.create(
        model=model,
        messages=messages,
        **options,
    )
    return response.choices[0].message.content or ""
