"""Fundamental Research agent and CMA connector tests. Part A.

No network: tests/conftest.py serves CMA's real files of 14 December 2026 from
tests/fixtures/cma/.
"""

from __future__ import annotations

from datetime import date

import httpx
import pytest

from nexora.agents import fundamental
from nexora.data import cma
from nexora.schemas import Goal, RunState

GOAL = Goal(goal_type="retirement", target_amount=1_000_000, years=20, risk_comfort="balanced")
STATE = RunState(run_id="test", goal=GOAL)


def _answer_with(status: int, body: bytes = b"") -> None:
    cma.transport = httpx.MockTransport(lambda request: httpx.Response(status, content=body))


def test_licensed_companies_per_year():
    data = cma.licensed_companies()
    assert data.counts == {2020: 126, 2021: 133, 2022: 139, 2023: 149, 2024: 361, 2025: 254}
    assert data.latest_year == 2025
    assert data.page_url == cma.BY_EMIRATE_PAGE


def test_revoked_licences_per_year():
    data = cma.revoked_licences()
    assert data.counts == {2020: 12, 2021: 12, 2022: 6, 2023: 4, 2024: 3, 2025: 5}


def test_issuers_stay_empty_and_the_gap_says_why():
    result = fundamental.run_fundamental(STATE)
    assert result.issuers == []
    assert fundamental.NO_ISSUERS_GAP in result.coverage_gaps
    assert fundamental.IMAGES_ONLY_GAP in result.coverage_gaps


def test_totals_are_evidence_citing_cma():
    result = fundamental.run_fundamental(STATE)
    by_id = {e.source_id: e for e in result.evidence}
    licensed = by_id["fundamental:cma:licensed:2025"]
    assert licensed.claim.startswith("CMA licensed 254 companies in 2025, against 361 in 2024.")
    revoked = by_id["fundamental:cma:revoked:2025"]
    assert "5 licensed companies in 2025" in revoked.claim
    for record in result.evidence:
        assert cma.CITATION in record.claim
        assert record.publisher == cma.PUBLISHER
        assert record.url and record.url.startswith(cma.PAGES)
        assert record.data_date == date(2025, 12, 31)


@pytest.mark.parametrize(("status", "body"), [(503, b""), (200, b"not a spreadsheet")])
def test_an_outage_leaves_gaps_not_errors(status, body):
    _answer_with(status, body)
    result = fundamental.run_fundamental(STATE)
    assert result.evidence == [] and result.issuers == []
    assert any("could not be read" in gap for gap in result.coverage_gaps)


def test_an_outage_serves_the_last_good_totals(monkeypatch):
    first = cma.licensed_companies()
    monkeypatch.setattr(cma, "CACHE_SECONDS", 0)
    _answer_with(503)
    assert cma.licensed_companies() == first


def test_a_page_without_counts_is_unavailable():
    _answer_with(200, b"<html><body>No figures here</body></html>")
    with pytest.raises(cma.CmaUnavailableError):
        cma.revoked_licences()
