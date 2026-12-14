"""News & Sentiment agent: headlines from NewsData.io, scored for sentiment. Part A: Advait.

Scored by FinBERT when Hugging Face answers, otherwise by VADER (data/vader.py), a free
word-list scorer. Every evidence record names the scorer that was used.

Status is 'unavailable', with no items, when fallback sources are off, the news key is
missing, NewsData.io fails or nothing was found. It never makes up a headline or a score, and
each item has an evidence record with its link. No language model is used.
"""

from __future__ import annotations

import logging

from nexora.config import get_settings
from nexora.data import finbert, newsdata, vader
from nexora.schemas import Evidence, RunState, SentimentEvidence, SentimentItem

log = logging.getLogger(__name__)


def _unavailable(reason: str) -> SentimentEvidence:
    log.warning("News and Sentiment unavailable: %s", reason)
    return SentimentEvidence(status="unavailable", items=[], evidence=[])


def _score(titles: list[str]) -> tuple[str, list[tuple[finbert.Label, float]]]:
    """The scorer's name and its (label, score) per title: FinBERT, else VADER."""
    if get_settings().hf_api_token:
        try:
            return "FinBERT", finbert.classify(titles)
        except finbert.FinbertUnavailableError as exc:
            log.warning("FinBERT unavailable, using VADER: %s", exc)
    return "VADER", vader.classify(titles)


def run_news(state: RunState) -> SentimentEvidence:
    del state  # The same market news for every goal; nothing about the person is sent.
    settings = get_settings()
    if not settings.enable_fallback_sources:
        return _unavailable("ENABLE_FALLBACK_SOURCES is not 1")
    if not settings.news_api_key:
        return _unavailable("NEWS_API_KEY is not set")
    try:
        articles = newsdata.latest_headlines()
        if not articles:
            return _unavailable("no headlines found")
    except newsdata.NewsUnavailableError as exc:
        return _unavailable(str(exc))
    scorer, scores = _score([article.title for article in articles])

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
                claim=f"{article.source} published '{article.title}'. {scorer} reads it as "
                f"{label} (score {score:.2f}). News data by NewsData.io "
                f"({newsdata.HOME_PAGE}).",
                source_name=f"{article.source}, via NewsData.io",
                publisher=article.source,
                url=article.url,
                retrieved_at=article.retrieved_at,
                data_date=article.published_at.date() if article.published_at else None,
            )
        )
    return SentimentEvidence(status="ok", items=items, evidence=evidence)
