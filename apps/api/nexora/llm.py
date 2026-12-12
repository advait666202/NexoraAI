"""The one LLM client for Nexora AI. Every agent calls complete() from here. Part A: Advait.

Calls go through Vercel AI Gateway's OpenAI-compatible endpoint with the
openai SDK. The key is AI_GATEWAY_API_KEY and the model is LLM_MODEL.

If AI_GATEWAY_API_KEY is empty, complete() returns PLACEHOLDER_TEXT and calls
no model, so the app, the tests and stub runs work without a key.

LLMs never do the maths. Use complete() to read, summarise and explain. Never
take a number from its reply and use it in a calculation: every figure comes
from the engine.
"""

from __future__ import annotations

from functools import lru_cache

from openai import OpenAI

from nexora.config import AI_GATEWAY_BASE_URL, get_settings

PLACEHOLDER_TEXT = "[LLM placeholder: AI_GATEWAY_API_KEY is not set, so no model was called.]"

# One agent run must finish well inside Vercel's 300-second limit.
REQUEST_TIMEOUT_SECONDS = 60.0
MAX_RETRIES = 2


class LLMConfigError(RuntimeError):
    """AI_GATEWAY_API_KEY is set but LLM_MODEL is not."""


@lru_cache(maxsize=1)
def _client(api_key: str) -> OpenAI:
    return OpenAI(
        api_key=api_key,
        base_url=AI_GATEWAY_BASE_URL,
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

    Returns PLACEHOLDER_TEXT when AI_GATEWAY_API_KEY is empty. temperature and
    max_tokens are sent only when given, because some models reject them.
    """
    settings = get_settings()
    if not settings.ai_gateway_api_key:
        return PLACEHOLDER_TEXT
    if not settings.llm_model:
        raise LLMConfigError(
            "AI_GATEWAY_API_KEY is set but LLM_MODEL is empty. "
            "Set LLM_MODEL to a model id from the AI Gateway model list."
        )

    messages = []
    if system:
        messages.append({"role": "system", "content": system})
    messages.append({"role": "user", "content": prompt})

    options: dict[str, float | int] = {}
    if temperature is not None:
        options["temperature"] = temperature
    if max_tokens is not None:
        options["max_tokens"] = max_tokens

    response = _client(settings.ai_gateway_api_key).chat.completions.create(
        model=settings.llm_model,
        messages=messages,
        **options,
    )
    return response.choices[0].message.content or ""
