"""Investor Profiling agent tests. Part A. No key, no data, no network."""

from __future__ import annotations

import pytest

from nexora.agents.profiling import missing_fields, risk_band, run_profiling
from nexora.config import get_settings
from nexora.orchestrator import get_graph, start_run
from nexora.plan import planning_assumptions
from nexora.schemas import Goal, RunState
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


def _state(goal: Goal) -> RunState:
    return RunState(run_id="test", goal=goal)


def test_base_case_profile():
    profile = run_profiling(_state(BASE_CASE))
    assert profile.goal == BASE_CASE
    assert profile.risk_band == "balanced"
    assert profile.volatility_assumption == planning_assumptions(BASE_CASE).volatility == 0.1609
    assert profile.currency == "AED"
    assert profile.missing_fields == []


@pytest.mark.parametrize(
    ("comfort", "years", "band"),
    [
        ("bold", 20, "bold"),
        ("bold", 6, "bold"),
        ("bold", 5, "balanced"),
        ("bold", 4, "balanced"),
        ("bold", 3, "cautious"),
        ("balanced", 1, "cautious"),
        ("balanced", 5, "balanced"),
        ("cautious", 30, "cautious"),  # never raised above the person's comfort
    ],
)
def test_risk_band_is_comfort_capped_by_horizon(comfort, years, band):
    assert risk_band(comfort, years) == band


def test_left_out_fields_are_reported():
    short = Goal(goal_type="education", target_amount=200_000, years=10, risk_comfort="bold")
    assert missing_fields(short) == ["current_savings", "monthly_saving", "exclusions"]
    assert run_profiling(_state(short)).missing_fields == [
        "current_savings",
        "monthly_saving",
        "exclusions",
    ]


@pytest.fixture
def stub_run(monkeypatch):
    monkeypatch.setenv("USE_STUBS", "1")
    monkeypatch.delenv("DATABASE_URL", raising=False)
    for cached in (get_settings, get_graph, get_store):
        cached.cache_clear()
    yield
    for cached in (get_settings, get_graph, get_store):
        cached.cache_clear()


def test_missing_fields_survive_a_full_run(stub_run):
    short = Goal(goal_type="education", target_amount=200_000, years=10, risk_comfort="bold")
    run = start_run(short)
    assert run.stage == "awaiting_approval"
    assert run.investor_profile is not None
    assert run.investor_profile.missing_fields == [
        "current_savings",
        "monthly_saving",
        "exclusions",
    ]


def test_the_real_agent_runs_even_with_stubs_on(stub_run):
    run = start_run(
        Goal(goal_type="investments", target_amount=100_000, years=2, risk_comfort="bold")
    )
    assert run.investor_profile is not None
    assert run.investor_profile.risk_band == "cautious"  # the stand-in would have said bold
