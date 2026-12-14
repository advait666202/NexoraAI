"""NewsData.io connector: recent headlines about UAE markets. Part A: Advait.

A fallback source (docs/Nexora_AI_Tech_Stack.md, section 3A.3): Bayanat lists no news
dataset. It is used only when ENABLE_FALLBACK_SOURCES=1 and NEWS_API_KEY is set, on the free
plan. Its terms ask for attribution to NewsData.io, so every evidence record carries it.
The key travels in a header, never in the URL, so it cannot end up in a logged address.
Only the headline, link, source and date are used.
"""

from __future__ import annotations

import time
from dataclasses import dataclass
from datetime import UTC, datetime

import httpx

from nexora.config import get_settings

URL = "https://newsdata.io/api/1/latest"
HOME_PAGE = "https://newsdata.io"
# The free plan caps a query at 100 characters.
QUERY = '"Abu Dhabi Securities Exchange" OR "Dubai Financial Market"'
TIMEOUT_SECONDS = 15.0
CACHE_SECONDS = 3600  # the free plan has a daily credit limit

# Tests set this to an httpx.MockTransport; None means the real network.
transport: httpx.BaseTransport | None = None


class NewsUnavailableError(RuntimeError):
    """No headlines could be read."""


@dataclass(frozen=True)
class Article:
    article_id: str
    title: str
    url: str
    source: str
    published_at: datetime | None
    retrieved_at: datetime


_cache: dict[str, tuple[float, list[Article]]] = {}


def _published(raw: object) -> datetime | None:
    """NewsData's 'YYYY-MM-DD HH:MM:SS', which is in UTC."""
    try:
        return datetime.strptime(str(raw), "%Y-%m-%d %H:%M:%S").replace(tzinfo=UTC)
    except ValueError:
        return None


def latest_headlines(limit: int = 10) -> list[Article]:
    """Recent English headlines about the UAE exchanges, newest first, without repeats."""
    saved = _cache.get(QUERY)
    if saved and time.monotonic() - saved[0] < CACHE_SECONDS:
        return saved[1][:limit]
    key = get_settings().news_api_key
    if not key:
        raise NewsUnavailableError("NEWS_API_KEY is not set")
    try:
        with httpx.Client(timeout=TIMEOUT_SECONDS, transport=transport) as client:
            response = client.get(
                URL, params={"q": QUERY, "language": "en"}, headers={"X-ACCESS-KEY": key}
            )
            response.raise_for_status()
            body = response.json()
    except (httpx.HTTPError, ValueError) as exc:
        raise NewsUnavailableError(f"NewsData.io did not answer ({type(exc).__name__})") from exc
    if not isinstance(body, dict) or body.get("status") != "success":
        raise NewsUnavailableError("NewsData.io refused the request")

    now = datetime.now(UTC)
    articles: list[Article] = []
    seen: set[str] = set()
    for row in body.get("results") or []:
        title = str(row.get("title") or "").strip()
        link = str(row.get("link") or "").strip()
        if not title or not link or title.lower() in seen:
            continue
        seen.add(title.lower())
        articles.append(
            Article(
                article_id=str(row.get("article_id") or link),
                title=title,
                url=link,
                source=str(row.get("source_name") or row.get("source_id") or "unknown source"),
                published_at=_published(row.get("pubDate")),
                retrieved_at=now,
            )
        )
    _cache[QUERY] = (time.monotonic(), articles)
    return articles[:limit]
