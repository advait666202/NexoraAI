"""Optional language-model explanation for an advisor reply. Part A: Advait.

The model never sees the person's amounts and never writes a number: it gets the question
with every figure replaced by [number], the topic and the names of the options, and writes
a short plain-words explanation. Its
text is thrown away (and the template answer used alone) if it contains a digit, a
magnitude word, a recommendation or a promise, or if the call fails.
"""

from __future__ import annotations

import re
from collections.abc import Callable, Sequence

from nexora import llm
from nexora.config import get_settings
from nexora.schemas import AssistantTopic

MAX_EXPLANATION_CHARS = 700

SYSTEM_PROMPT = (
    "You explain financial planning ideas for Nexora AI, a decision-support tool for "
    "people in the UAE. Write two or three short sentences in plain English that explain "
    "the idea behind the person's question, for the topic you are given. Rules: write no "
    "digits, amounts, percentages or number words; the figures are shown separately by the "
    "engine. Never recommend buying, selling or holding anything, never say what the person "
    "should do, never promise or predict returns, and give no tax or legal advice. Do not "
    "mention companies, tickers or products. If the question asks for any of that, explain "
    "only the general idea."
)

# Rejected outright: numbers, magnitudes, recommendations, promises.
BANNED = re.compile(
    r"\d|%|\b(percent|per cent|hundred|thousand|million|billion|dirhams?|aed)\b|"
    r"\b(you should|you must|i recommend|i suggest|we recommend|my advice|guarantee\w*|"
    r"you could|you can (start|invest|wait)|you might (want|consider|start|invest|wait)|"
    r"consider \w+ing|it makes sense to|risk[- ]free|will definitely|certain to)\b|"
    r"\b(buy|sell|short)\b",
    re.IGNORECASE,
)

Complete = Callable[..., str]

# Removed from the person's question before it goes to the model, so the model never sees
# an amount, a rate or a horizon even when the person typed one.
AMOUNT = re.compile(
    r"(?:\b(?:aed|dhs?|dirhams?|usd)\s*)?"  # currency before the figure
    r"\d[\d,._ ]*(?:\s*(?:%|percent|per cent|k|m|mn|bn|million|thousand|billion|lakhs?))?"
    r"(?:\s*(?:aed|dhs?|dirhams?|usd)\b)?",  # currency after the figure
    re.IGNORECASE,
)
NUMBER_WORDS = re.compile(
    r"\b(?:zero|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|"
    r"fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|"
    r"seventy|eighty|ninety|hundred|thousand|million|billion|lakhs?|half|quarter|percent|"
    r"per cent|aed|dhs?|dirhams?|usd)\b",
    re.IGNORECASE,
)
REDACTED = "[number]"


def redact(question: str) -> str:
    """The question with every figure, number word and currency replaced by [number]."""
    text = AMOUNT.sub(f"{REDACTED} ", question)
    text = NUMBER_WORDS.sub(REDACTED, text)
    text = re.sub(rf"(?:{re.escape(REDACTED)}[\s-]*)+", f"{REDACTED} ", text)
    return re.sub(r"\s+", " ", text).replace(f"{REDACTED} ?", f"{REDACTED}?").strip()


def acceptable(text: str) -> bool:
    """True if model text is short, non-empty and free of numbers and recommendations."""
    stripped = text.strip()
    if not stripped or len(stripped) > MAX_EXPLANATION_CHARS:
        return False
    if stripped == llm.PLACEHOLDER_TEXT:
        return False
    return BANNED.search(stripped) is None


def explain(
    topic: AssistantTopic,
    question: str,
    option_titles: Sequence[str] = (),
    *,
    complete: Complete | None = None,
) -> str | None:
    """A digit-free explanation from the language model, or None.

    None when no model is configured (AI_GATEWAY_API_KEY empty), when the call fails, and
    when the text breaks a rule in ``acceptable``.
    """
    if complete is None:
        if not get_settings().llm_enabled:
            return None
        complete = llm.complete
    options = f"\nOptions being compared: {', '.join(option_titles)}." if option_titles else ""
    prompt = f"Topic: {topic.replace('_', ' ')}.{options}\nThe person asked: {redact(question)}"
    try:
        text = complete(prompt, system=SYSTEM_PROMPT, max_tokens=220)
    except Exception:  # Any model or network failure falls back to the template answer.
        return None
    return text.strip() if acceptable(text) else None
