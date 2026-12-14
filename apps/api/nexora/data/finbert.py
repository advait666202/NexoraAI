"""FinBERT sentiment through the Hugging Face Inference API. Part A: Advait.

The model runs on Hugging Face, so the deployment never carries PyTorch. Only public
headlines are sent. Needs HF_API_TOKEN.
"""

from __future__ import annotations

import time
from typing import Literal

import httpx

from nexora.config import get_settings

URL = "https://router.huggingface.co/hf-inference/models/ProsusAI/finbert"
TIMEOUT_SECONDS = 30.0
RETRY_WAIT_SECONDS = 3.0  # one retry while the model loads (HTTP 503)
LABELS = ("positive", "negative", "neutral")

Label = Literal["positive", "negative", "neutral"]

# Tests set this to an httpx.MockTransport; None means the real network.
transport: httpx.BaseTransport | None = None


class FinbertUnavailableError(RuntimeError):
    """No scores could be read."""


def _best(scores: list[dict]) -> tuple[Label, float]:
    top = max(scores, key=lambda item: item["score"])
    label = str(top["label"]).lower()
    if label not in LABELS:
        raise FinbertUnavailableError("unexpected label from FinBERT")
    return label, min(max(float(top["score"]), 0.0), 1.0)


def _parse(data: object, count: int) -> list[tuple[Label, float]]:
    """One (label, score) per text. The API answers in one of two nestings."""
    try:
        if isinstance(data, list) and len(data) == count:
            return [_best(row if isinstance(row, list) else [row]) for row in data]
        if isinstance(data, list) and len(data) == 1 and len(data[0]) == count:
            return [_best([row]) for row in data[0]]
    except (KeyError, TypeError, ValueError) as exc:
        raise FinbertUnavailableError("unexpected FinBERT response") from exc
    raise FinbertUnavailableError("unexpected FinBERT response")


def classify(texts: list[str]) -> list[tuple[Label, float]]:
    token = get_settings().hf_api_token
    if not token:
        raise FinbertUnavailableError("HF_API_TOKEN is not set")
    if not texts:
        return []
    try:
        with httpx.Client(timeout=TIMEOUT_SECONDS, transport=transport) as client:
            for attempt in (1, 2):
                response = client.post(
                    URL, headers={"Authorization": f"Bearer {token}"}, json={"inputs": texts}
                )
                if response.status_code == 503 and attempt == 1:
                    time.sleep(RETRY_WAIT_SECONDS)
                    continue
                break
            response.raise_for_status()
            data = response.json()
    except (httpx.HTTPError, ValueError) as exc:
        raise FinbertUnavailableError(
            f"Hugging Face did not answer ({type(exc).__name__})"
        ) from exc
    return _parse(data, len(texts))
