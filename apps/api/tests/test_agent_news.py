"""News & Sentiment agent tests. Part A. No real key and no network."""

from __future__ import annotations

import json
from datetime import date

import httpx
import pytest

from nexora.agents.news import run_news
from nexora.config import get_settings
from nexora.data import finbert, newsdata
from nexora.schemas import Goal, RunState

GOAL = Goal(goal_type="retirement", target_amount=1_000_000, years=20, risk_comfort="balanced")
STATE = RunState(run_id="test", goal=GOAL)

ROW = {
    "article_id": "a1",
    "title": "Dubai Financial Market profit rises",
    "link": "https://example.test/a1",
    "source_name": "Example Daily",
    "pubDate": "2026-12-14 09:30:00",
}
SECOND = {**ROW, "article_id": "a2", "title": "ADX falls", "link": "https://example.test/a2"}


def _scores(label: str, score: float) -> list[dict]:
    others = [name for name in finbert.LABELS if name != label]
    return [{"label": label, "score": score}] + [{"label": n, "score": 0.01} for n in others]


@pytest.fixture
def switched_on(monkeypatch):
    monkeypatch.setenv("ENABLE_FALLBACK_SOURCES", "1")
    monkeypatch.setenv("NEWS_API_KEY", "test-news-key")
    monkeypatch.setenv("HF_API_TOKEN", "test-hf-token")
    get_settings.cache_clear()


def _news_answers(rows: list[dict], seen: list[httpx.Request] | None = None) -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        if seen is not None:
            seen.append(request)
        return httpx.Response(200, json={"status": "success", "results": rows})

    newsdata.transport = httpx.MockTransport(handler)


def _finbert_answers(body: object) -> None:
    finbert.transport = httpx.MockTransport(lambda r: httpx.Response(200, content=json.dumps(body)))


def test_without_a_news_key_it_is_unavailable(monkeypatch):
    monkeypatch.setenv("ENABLE_FALLBACK_SOURCES", "1")
    get_settings.cache_clear()
    result = run_news(STATE)
    assert (result.status, result.items, result.evidence) == ("unavailable", [], [])


def test_the_fallback_switch_off_calls_nothing(switched_on, monkeypatch):
    seen: list[httpx.Request] = []
    _news_answers([ROW], seen)
    monkeypatch.setenv("ENABLE_FALLBACK_SOURCES", "0")
    get_settings.cache_clear()
    assert run_news(STATE).status == "unavailable"
    assert seen == []


def test_headlines_are_scored_and_sourced(switched_on):
    seen: list[httpx.Request] = []
    _news_answers([ROW, SECOND, ROW], seen)  # the repeat is dropped
    _finbert_answers([_scores("positive", 0.9), _scores("negative", 0.8)])
    result = run_news(STATE)

    assert result.status == "ok"
    assert [(i.label, i.score) for i in result.items] == [("positive", 0.9), ("negative", 0.8)]
    first = result.evidence[0]
    assert first.source_id == "news:a1" and first.url == ROW["link"]
    assert first.data_date == date(2026, 12, 14)
    assert "NewsData.io" in first.claim and "FinBERT reads it as" in first.claim
    assert seen[0].headers["X-ACCESS-KEY"] == "test-news-key"
    assert "test-news-key" not in str(seen[0].url)


def test_the_other_finbert_nesting_is_read(switched_on):
    _news_answers([ROW, SECOND])
    _finbert_answers([[{"label": "neutral", "score": 0.7}, {"label": "negative", "score": 0.6}]])
    assert [i.label for i in run_news(STATE).items] == ["neutral", "negative"]


@pytest.mark.parametrize("body", [{"error": "x"}, [], [[{"label": "other", "score": 1}]]])
def test_a_bad_finbert_answer_falls_back_to_vader(switched_on, body):
    _news_answers([ROW])
    _finbert_answers(body)
    result = run_news(STATE)
    assert result.status == "ok"
    assert "VADER reads it as" in result.evidence[0].claim


def test_without_a_hugging_face_token_vader_scores(switched_on, monkeypatch):
    monkeypatch.setenv("HF_API_TOKEN", "")
    get_settings.cache_clear()
    _news_answers(
        [
            {**ROW, "title": "Great results: profits soar and investors are delighted"},
            {**SECOND, "title": "Terrible losses as shares crash in a disaster"},
            {**ROW, "article_id": "a3", "title": "The exchange is in Dubai"},
        ]
    )
    result = run_news(STATE)
    assert [i.label for i in result.items] == ["positive", "negative", "neutral"]
    assert all(0 <= i.score <= 1 for i in result.items)
    assert all("VADER" in e.claim and "FinBERT" not in e.claim for e in result.evidence)


def test_a_news_outage_is_unavailable(switched_on):
    newsdata.transport = httpx.MockTransport(lambda r: httpx.Response(429))
    assert run_news(STATE).status == "unavailable"


def test_no_headlines_is_unavailable(switched_on):
    _news_answers([])
    assert run_news(STATE).status == "unavailable"
