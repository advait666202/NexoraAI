"""Market Research agent and World Bank connector tests. Part A.

No key and no network: tests/conftest.py serves the World Bank from a saved fixture
(tests/fixtures/worldbank/ARE_FP.CPI.TOTL.ZG.json, the real response of 14 December 2026).
"""

from __future__ import annotations

from datetime import date

import httpx
import pytest

from nexora.agents import market
from nexora.data import dfm, worldbank
from nexora.schemas import Goal, RunState

GOAL = Goal(goal_type="retirement", target_amount=1_000_000, years=20, risk_comfort="balanced")
STATE = RunState(run_id="test", goal=GOAL)


def _answer_with(status: int, body: str = "") -> None:
    worldbank.transport = httpx.MockTransport(lambda request: httpx.Response(status, text=body))


# --- connector ---------------------------------------------------------------------


def test_latest_inflation_reads_the_newest_year():
    value = worldbank.latest_inflation()
    assert value.year == 2025
    assert value.value == pytest.approx(1.250865245598)
    assert value.as_decimal == pytest.approx(0.01250865245598)
    assert value.last_updated == date(2026, 11, 11)


def test_years_without_a_value_are_skipped():
    body = (
        '[{"lastupdated":"2026-11-11"},[{"date":"2026","value":null},{"date":"2024","value":2.5}]]'
    )
    _answer_with(200, body)
    assert worldbank.latest_inflation().year == 2024


@pytest.mark.parametrize(
    ("status", "body"),
    [(503, ""), (200, "not json"), (200, '[{"message":"bad"}]'), (200, "[{}, []]")],
)
def test_a_bad_answer_with_nothing_saved_raises(status, body):
    _answer_with(status, body)
    with pytest.raises(worldbank.WorldBankUnavailableError):
        worldbank.latest_inflation()


def test_an_outage_serves_the_last_good_value(monkeypatch):
    first = worldbank.latest_inflation()
    monkeypatch.setattr(worldbank, "CACHE_SECONDS", 0)  # force a fresh call
    _answer_with(503)
    assert worldbank.latest_inflation() == first


# --- agent -------------------------------------------------------------------------


def test_market_research_has_inflation_with_its_evidence():
    research = market.run_market(STATE)
    assert research.inflation_rate == pytest.approx(0.0125087, abs=1e-6)
    record = next(e for e in research.evidence if e.source_id == "market:inflation:ARE:2025")
    assert record.publisher == worldbank.PUBLISHER
    assert record.url == worldbank.INDICATOR_PAGE
    assert record.data_date == date(2025, 12, 31)
    assert "1.25%" in record.claim and "CC BY 4.0" in record.claim


def test_prices_are_the_dfm_file_and_carry_its_date():
    research = market.run_market(STATE)
    data = dfm.daily_closes()
    (series,) = research.benchmarks
    assert research.assets == []
    assert series.symbol == "DFMGI"
    assert series.last_price == data.closes[-1]
    assert series.data_date == data.days[-1]
    assert series.daily_returns == data.returns
    assert market.NOT_LIVE_GAP in research.coverage_gaps
    record = next(e for e in research.evidence if e.source_id == "market:dfm:dfmgi")
    assert record.publisher == dfm.PUBLISHER and record.url == dfm.PAGE
    assert record.data_date == data.days[-1]


def test_without_the_dfm_file_no_prices_are_made_up(monkeypatch, tmp_path):
    monkeypatch.setattr(dfm, "FILE", tmp_path / "missing.csv")
    dfm.daily_closes.cache_clear()
    research = market.run_market(STATE)
    dfm.daily_closes.cache_clear()
    assert research.benchmarks == [] and research.assets == []
    assert any("No DFM price history" in gap for gap in research.coverage_gaps)
    assert "market:dfm:dfmgi" not in {e.source_id for e in research.evidence}


def test_without_the_world_bank_inflation_is_none_and_the_gap_says_why():
    _answer_with(503)
    research = market.run_market(STATE)
    assert research.inflation_rate is None
    assert any("World Bank inflation could not be read" in gap for gap in research.coverage_gaps)
    assert [e.source_id for e in research.evidence] == [
        "market:dfm:dfmgi",
        "market:assumption:return",
    ]
    assert any("platform default" in gap for gap in research.coverage_gaps)


def test_every_figure_has_evidence():
    research = market.run_market(STATE)
    ids = {e.source_id for e in research.evidence}
    assert {"market:dfm:dfmgi", "market:inflation:ARE:2025"} <= ids
    assert research.risk_free_rate is None
    assert market.NO_RISK_FREE_GAP in research.coverage_gaps
