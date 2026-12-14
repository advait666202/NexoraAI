"""Planning assumptions from published data. No key, no network (World Bank fixtures)."""

from __future__ import annotations

import httpx
import pytest

from nexora import assumptions
from nexora.data import worldbank

FALLBACK = assumptions.DEFAULT_ASSUMPTIONS


def _answer(monkeypatch, handler) -> None:
    monkeypatch.setattr(worldbank, "transport", httpx.MockTransport(handler))


def _index_rows(values: dict[int, float | None]):
    rows = [{"date": str(year), "value": value} for year, value in values.items()]

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json=[{"page": 1}, rows])

    return handler


def test_return_and_volatility_come_from_the_last_ten_index_years():
    basis = assumptions.planning_basis()

    assert [year for year, _ in basis.window] == list(range(2016, 2026))
    assert basis.assumptions.annual_rate == 0.0418
    assert basis.assumptions.volatility == 0.1609
    assert basis.assumptions.inflation == 0.0125
    records = basis.evidence("market")
    assert [r.source_id for r in records] == [
        "market:assumption:return",
        "market:assumption:inflation",
    ]
    assert records[0].publisher == worldbank.PUBLISHER and records[0].data_date.year == 2025


def test_too_few_years_uses_the_default_return(monkeypatch):
    _answer(monkeypatch, _index_rows({year: 5.0 for year in range(2021, 2026)}))
    basis = assumptions.planning_basis()

    assert basis.index is None
    assert basis.assumptions.annual_rate == FALLBACK.annual_rate
    assert basis.assumptions.volatility == FALLBACK.volatility
    assert "platform default" in basis.describe_return()


def test_an_outage_uses_every_default_and_says_so(monkeypatch):
    _answer(monkeypatch, lambda request: httpx.Response(503))
    basis = assumptions.planning_basis()

    assert basis.assumptions == FALLBACK
    assert all(r.url is None and "platform default" in r.claim for r in basis.evidence("x"))


def test_figures_are_cached(monkeypatch):
    first = assumptions.planning_basis()
    _answer(monkeypatch, lambda request: pytest.fail("fetched again"))
    assert assumptions.planning_basis() is first
