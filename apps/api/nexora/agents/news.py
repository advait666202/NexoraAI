"""News & Sentiment agent: headlines from NewsData.io, scored by FinBERT. Part A: Advait.

Status is 'unavailable', with no items, when fallback sources are off, a key is missing, a
service fails or nothing was found. It never makes up a headline or a score: each score is
FinBERT's, and each item has an evidence record with its link. No language model is used.
"""

from __future__ import annotations

import logging

from nexora.config import get_settings
from nexora.data import finbert, newsdata
from nexora.schemas import Evidence, RunState, SentimentEvidence, SentimentItem

log = logging.getLogger(__name__)


def _unavailable(reason: str) -> SentimentEvidence:
    log.warning("News and Sentiment unavailable: %s", reason)
    return SentimentEvidence(status="unavailable", items=[], evidence=[])


def run_news(state: RunState) -> SentimentEvidence:
    del state  # The same market news for every goal; nothing about the person is sent.
    settings = get_settings()
    if not settings.enable_fallback_sources:
        return _unavailable("ENABLE_FALLBACK_SOURCES is not 1")
    if not settings.news_api_key or not settings.hf_api_token:
        return _unavailable("NEWS_API_KEY or HF_API_TOKEN is not set")
    try:
        articles = newsdata.latest_headlines()
        if not articles:
            return _unavailable("no headlines found")
        scores = finbert.classify([article.title for article in articles])
    except (newsdata.NewsUnavailableError, finbert.FinbertUnavailableError) as exc:
        return _unavailable(str(exc))

    items: list[SentimentItem] = []
    evidence: list[Evidence] = []
    for article, (label, score) in zip(articles, scores, strict=True):
        items.append(
            SentimentItem(
                headline=article.title,
                issuer=None,
                label=label,
                score=score,
                url=article.url,
                published_at=article.published_at,
            )
        )
        evidence.append(
            Evidence(
                source_id=f"news:{article.article_id}",
                claim=f"{article.source} published '{article.title}'. FinBERT reads it as "
                f"{label} (confidence {score:.2f}). News data by NewsData.io "
                f"({newsdata.HOME_PAGE}).",
                source_name=f"{article.source}, via NewsData.io",
                publisher=article.source,
                url=article.url,
                retrieved_at=article.retrieved_at,
                data_date=article.published_at.date() if article.published_at else None,
            )
        )
    return SentimentEvidence(status="ok", items=items, evidence=evidence)
