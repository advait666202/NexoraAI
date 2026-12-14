"""VADER sentiment: a free word-list scorer that runs inside the app. Part A: Advait.

Used when FinBERT cannot be (no HF_API_TOKEN, or no Hugging Face credit). It is a general
English scorer, not a financial one, so it is less accurate than FinBERT. No key, no network.
"""

from __future__ import annotations

from functools import lru_cache
from typing import Literal

from vaderSentiment.vaderSentiment import SentimentIntensityAnalyzer

# VADER's published cut-offs for its compound score, which runs from -1 to 1.
THRESHOLD = 0.05

Label = Literal["positive", "negative", "neutral"]


@lru_cache(maxsize=1)
def _analyzer() -> SentimentIntensityAnalyzer:
    return SentimentIntensityAnalyzer()


def classify(texts: list[str]) -> list[tuple[Label, float]]:
    """(label, strength) per text. Strength is how strongly the wording leans, 0 to 1."""
    results: list[tuple[Label, float]] = []
    for text in texts:
        compound = _analyzer().polarity_scores(text)["compound"]
        if compound >= THRESHOLD:
            results.append(("positive", abs(compound)))
        elif compound <= -THRESHOLD:
            results.append(("negative", abs(compound)))
        else:
            results.append(("neutral", 1.0 - abs(compound)))
    return results
