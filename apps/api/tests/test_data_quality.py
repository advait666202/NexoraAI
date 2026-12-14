"""Quality gate tests. No key, no network.

A real run's data passes, with a licence note per source and the DFM file named.
Missing history, percentage returns and future-dated prices fail the gate; out-of-date data,
non-UTC timestamps and a percentage inflation rate are recorded without failing it, and the
critic lists them as known limits.
"""

from __future__ import annotations

from datetime import UTC, date, datetime, timedelta, timezone

import pytest

from nexora.agents import critic
from nexora.config import get_settings
from nexora.data import quality
from nexora.orchestrator import get_graph, start_run
from nexora.schemas import (
    Evidence,
    Goal,
    MarketResearch,
    PriceSeries,
    RunState,
    SentimentEvidence,
    SentimentItem,
)
from nexora.store import get_store

BASE_CASE = Goal(
    goal_type="retirement",
    target_amount=1_000_000,
    years=20,
    current_savings=50_000,
    monthly_saving=2_500,
    risk_comfort="balanced",
    exclusions=[],
)
# The run's own records are stamped with the real time, so the checks run a minute later.
NOW = datetime.now(UTC) + timedelta(minutes=1)
OLD = NOW.date() - timedelta(days=14)

_RUNS: dict[str, RunState] = {}


def _reset() -> None:
    get_settings.cache_clear()
    get_graph.cache_clear()
    get_store.cache_clear()


@pytest.fixture(autouse=True)
def without_stubs(monkeypatch):
    monkeypatch.setenv("USE_STUBS", "0")
    monkeypatch.delenv("DATABASE_URL", raising=False)
    _reset()
    yield
    _reset()


@pytest.fixture
def state() -> RunState:
    """A finished run's state, made once and copied for every test."""
    if "base" not in _RUNS:
        _RUNS["base"] = start_run(BASE_CASE)
    return _RUNS["base"].model_copy(deep=True)


def _series(**changes) -> PriceSeries:
    values = {
        "symbol": "TEST",
        "last_price": 100.0,
        "data_date": NOW.date(),
        "daily_returns": [0.01, -0.005, 0.002],
    }
    return PriceSeries(**{**values, **changes})


def _with_series(state: RunState, *series: PriceSeries) -> RunState:
    market = state.market_research.model_copy(update={"benchmarks": list(series), "assets": []})
    return state.model_copy(update={"market_research": market})


def _check(state: RunState):
    return quality.check_quality(state, now=NOW)


# --- a real run ---------------------------------------------------------------------------


def test_a_real_run_passes_with_a_licence_note_per_source(state):
    report = quality.check_quality(state)

    assert report.passed is True
    # The DFM file is a dated snapshot, so it is marked out of date once it is a week old.
    assert all(entry.startswith("DFMGI") for entry in report.stale_series)
    assert report.missing_values == []
    assert report.currency_issues == []
    assert report.licence_notes[0] == quality.DFM_NOTE
    assert quality.WORLD_BANK_NOTE in report.licence_notes
    assert quality.CMA_NOTE in report.licence_notes
    assert quality.NEWS_NOTE not in report.licence_notes  # no news without NEWS_API_KEY


def test_the_run_uses_the_real_gate(state):
    assert state.data_quality_report.licence_notes == quality.check_quality(state).licence_notes


# --- what fails the gate ------------------------------------------------------------------


def test_no_price_history_fails(state):
    report = _check(_with_series(state, _series(daily_returns=[0.01])))

    assert report.passed is False
    assert any("needs at least 2" in item for item in report.missing_values)
    assert "No price series with daily returns." in report.missing_values


def test_no_market_research_fails(state):
    report = _check(state.model_copy(update={"market_research": None}))
    assert report.passed is False


def test_percentage_returns_fail(state):
    report = _check(_with_series(state, _series(daily_returns=[1.5, -0.8, 0.3])))

    assert report.passed is False
    assert any("percentages, not decimals" in item for item in report.currency_issues)


def test_a_future_dated_series_fails(state):
    later = NOW.date() + timedelta(days=3)
    report = _check(_with_series(state, _series(data_date=later)))

    assert report.passed is False
    assert any("after today" in item for item in report.stale_series)


def test_the_run_stops_at_the_gate_with_the_reason(state, monkeypatch):
    from nexora.agents import market

    def percent_returns(run_state):
        return MarketResearch(benchmarks=[_series(daily_returns=[2.0, 1.0, -3.0])])

    monkeypatch.setattr(market, "run_market", percent_returns)
    run = start_run(BASE_CASE)

    assert run.stage == "failed"
    assert run.error.startswith("Quality gate")
    assert "percentages" in run.error
    assert run.risk_metrics is None


# --- what is recorded without failing -----------------------------------------------------


def test_an_old_series_is_marked_stale_but_passes(state):
    report = _check(_with_series(state, _series(data_date=OLD)))

    assert report.passed is True
    assert report.stale_series == [f"TEST, last {OLD.isoformat()}: older than 7 days."]


def test_a_short_series_next_to_a_usable_one_is_recorded(state):
    report = _check(_with_series(state, _series(), _series(symbol="SHORT", daily_returns=[])))

    assert report.passed is True
    assert any(item.startswith("SHORT:") for item in report.missing_values)


def test_old_yearly_data_is_marked_stale(state):
    market = state.market_research
    old = [
        record.model_copy(update={"data_date": date(NOW.year - 5, 12, 31)})
        if record.source_id.startswith("market:inflation")
        else record
        for record in market.evidence
    ]
    changed = state.model_copy(
        update={"market_research": market.model_copy(update={"evidence": old})}
    )
    report = _check(changed)

    assert report.passed is True
    assert (
        f"World Bank UAE inflation, last {NOW.year - 5}: older than 2 years." in report.stale_series
    )


def test_a_percentage_inflation_rate_is_a_unit_issue(state):
    market = state.market_research.model_copy(update={"inflation_rate": 1.25 * 100})
    report = _check(state.model_copy(update={"market_research": market}))

    assert report.passed is True
    assert any("looks like a percentage" in item for item in report.currency_issues)


def _news(published_at: datetime, retrieved_at: datetime) -> SentimentEvidence:
    record = Evidence(
        source_id="news:1",
        claim="A newspaper published 'Markets rise'. VADER reads it as positive (score 0.50). "
        "News data by NewsData.io (https://newsdata.io).",
        source_name="A newspaper, via NewsData.io",
        publisher="A newspaper",
        url="https://example.com/a",
        retrieved_at=retrieved_at,
    )
    item = SentimentItem(
        headline="Markets rise",
        label="positive",
        score=0.5,
        url="https://example.com/a",
        published_at=published_at,
    )
    return SentimentEvidence(status="ok", items=[item], evidence=[record])


def test_news_gets_its_licence_note_and_old_headlines_are_stale(state):
    news = _news(NOW - timedelta(days=30), NOW)
    report = _check(state.model_copy(update={"sentiment_evidence": news}))

    assert report.passed is True
    assert quality.NEWS_NOTE in report.licence_notes
    assert any(
        "older than 7 days" in item and "Markets rise" in item for item in report.stale_series
    )


def test_a_timestamp_not_in_utc_is_recorded(state):
    dubai = timezone(timedelta(hours=4))
    news = _news(NOW, NOW.astimezone(dubai))
    report = _check(state.model_copy(update={"sentiment_evidence": news}))

    assert report.passed is True
    assert any("is not in UTC" in item for item in report.stale_series)


def test_a_timestamp_after_now_is_recorded(state):
    news = _news(NOW, NOW + timedelta(hours=2))
    report = _check(state.model_copy(update={"sentiment_evidence": news}))
    assert any("later than now" in item for item in report.stale_series)


# --- the critic lists what the gate recorded ----------------------------------------------


def test_the_critic_lists_stale_data_as_a_known_limit(state):
    report = _check(_with_series(state, _series(data_date=OLD)))
    validation = critic.run_critic(state.model_copy(update={"data_quality_report": report}))

    assert validation.passed is True
    assert "Known limit: Date check: TEST, last 2026-11-30: older than 7 days." in [
        issue.detail for issue in validation.issues
    ]
