"""News & Sentiment agent: FinBERT on announcements. Part A: Advait (data session).

Signature from docs/Nexora_AI_Tech_Stack.md, section 6.1. No text source is connected yet,
so the agent returns status 'unavailable', as section 3A.3 says it must when there is no
text to score. The critic notes the gap.
"""

from __future__ import annotations

from nexora.schemas import RunState, SentimentEvidence


def run_news(state: RunState) -> SentimentEvidence:
    """Sentiment of announcements about the candidate issuers. Today: unavailable."""
    del state
    return SentimentEvidence(status="unavailable")
