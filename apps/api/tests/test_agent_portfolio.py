"""Portfolio Strategy agent tests.

No key and no network: the price series is the market agent's seeded synthetic series, built
in memory, and every expected figure is recomputed here with nexora.engine.
"""

from __future__ import annotations

from datetime import date

import pytest

from nexora.agents import portfolio, stubs
from nexora.agents.market import SYNTHETIC_SYMBOL, synthetic_series
from nexora.agents.portfolio import CASH, run_portfolio
from nexora.agents.risk import run_risk
from nexora.config import get_settings
from nexora.engine.monte_carlo import simulate
from nexora.engine.tvm import future_value, nominal_goal, required_monthly_saving
from nexora.orchestrator import get_graph, start_run
from nexora.plan import planning_assumptions
from nexora.schemas import Goal, MarketResearch, RunState, StrategyCandidates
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
SERIES = synthetic_series(date(2026, 12, 14))
ASSUMPTIONS = planning_assumptions(BASE_CASE)


def _state(goal: Goal = BASE_CASE, *, with_risk: bool = False) -> RunState:
    state = RunState(run_id="test", goal=goal, market_research=MarketResearch(benchmarks=[SERIES]))
    if with_risk:
        state = state.model_copy(update={"risk_metrics": run_risk(state)})
    return state


def _series_weight(option) -> float:
    return option.weights.get(SYNTHETIC_SYMBOL, 0.0)


def test_three_fixed_long_only_allocations_of_the_series_and_cash():
    result = run_portfolio(_state())

    assert isinstance(result, StrategyCandidates)
    assert [option.name.split(":")[0] for option in result.options] == [
        "Cautious",
        "Balanced",
        "Bold",
    ]
    assert [_series_weight(option) for option in result.options] == [0.3, 0.6, 0.9]
    for option in result.options:
        assert set(option.weights) == {SYNTHETIC_SYMBOL, CASH}
        assert all(0 <= weight <= 1 for weight in option.weights.values())
        assert sum(option.weights.values()) == pytest.approx(1)


def test_every_option_figure_comes_from_the_engine():
    state = _state(with_risk=True)
    # The published index volatility, not the synthetic series' own.
    volatility = ASSUMPTIONS.volatility
    assert volatility != state.risk_metrics.volatility_used
    result = run_portfolio(state)

    for option in [*result.options, result.benchmark]:
        weight = _series_weight(option)
        expected = simulate(
            BASE_CASE.current_savings,
            BASE_CASE.monthly_saving,
            weight * ASSUMPTIONS.annual_rate,
            ASSUMPTIONS.inflation,
            BASE_CASE.years,
            weight * volatility,
            BASE_CASE.target_amount,
        )
        # Cash earns nothing and does not move.
        assert option.expected_return == pytest.approx(weight * ASSUMPTIONS.annual_rate)
        assert option.volatility == pytest.approx(weight * volatility)
        assert option.p_goal_real == expected.p_goal_real
        assert option.median_real_value == expected.median_real


def test_more_of_the_series_means_more_return_and_more_risk():
    options = run_portfolio(_state()).options

    returns = [option.expected_return for option in options]
    volatilities = [option.volatility for option in options]
    assert returns == sorted(returns) and len(set(returns)) == 3
    assert volatilities == sorted(volatilities) and len(set(volatilities)) == 3


def test_the_plan_volatility_is_used_without_risk_metrics_too():
    result = run_portfolio(_state())
    bold = result.options[2]
    assert bold.volatility == pytest.approx(0.9 * ASSUMPTIONS.volatility)


def test_benchmark_is_an_equal_weight_mix():
    benchmark = run_portfolio(_state()).benchmark
    assert benchmark.weights == {SYNTHETIC_SYMBOL: 0.5, CASH: 0.5}
    assert benchmark.name.startswith("Equal weight")


def test_saving_more_option_reaches_the_goal_in_the_tvm_engine():
    result = run_portfolio(_state())
    balanced = result.options[1]
    save_more = result.saving_options[0]

    needed = required_monthly_saving(
        BASE_CASE.target_amount,
        BASE_CASE.current_savings,
        balanced.expected_return,
        ASSUMPTIONS.inflation,
        BASE_CASE.years,
    )
    assert save_more.monthly_saving == pytest.approx(needed)
    assert save_more.years == BASE_CASE.years
    reached = future_value(
        BASE_CASE.current_savings, needed, balanced.expected_return, BASE_CASE.years
    )
    target = nominal_goal(BASE_CASE.target_amount, ASSUMPTIONS.inflation, BASE_CASE.years)
    assert reached == pytest.approx(target)
    assert save_more.p_goal_real > balanced.p_goal_real


def test_saving_for_longer_option_is_the_first_year_that_is_enough():
    result = run_portfolio(_state())
    rate = result.options[1].expected_return
    longer = result.saving_options[1]

    assert longer.monthly_saving == BASE_CASE.monthly_saving
    assert longer.years > BASE_CASE.years

    def needed(years: int) -> float:
        return required_monthly_saving(
            BASE_CASE.target_amount, BASE_CASE.current_savings, rate, ASSUMPTIONS.inflation, years
        )

    assert needed(longer.years) <= BASE_CASE.monthly_saving
    assert needed(longer.years - 1) > BASE_CASE.monthly_saving


def test_saving_options_follow_the_risk_comfort():
    bold_goal = BASE_CASE.model_copy(update={"risk_comfort": "bold"})
    result = run_portfolio(_state(bold_goal))
    assert all("Bold" in option.name for option in result.saving_options)


def test_no_saving_for_longer_option_when_the_plan_already_saves_enough():
    rich = BASE_CASE.model_copy(update={"monthly_saving": 10_000})
    result = run_portfolio(_state(rich))
    assert len(result.saving_options) == 1


def test_fallback_note_says_why_the_allocations_are_fixed():
    note = run_portfolio(_state()).fallback_note
    assert "Fixed allocations" in note
    assert "only one price series" in note
    assert "synthetic" in note
    assert "0%" in note


def test_excluding_the_series_leaves_only_cash():
    goal = BASE_CASE.model_copy(update={"exclusions": ["synthetic-series"]})
    result = run_portfolio(_state(goal))

    assert len(result.options) == 1
    only = result.options[0]
    assert only.weights == {CASH: 1.0}
    assert only.expected_return == 0
    assert only.volatility == 0
    assert result.benchmark == only
    assert "excluded" in result.fallback_note
    # Cash never grows, so the deflated balance stays below the goal.
    assert only.p_goal_real == 0


def test_excluding_cash_leaves_only_the_series():
    goal = BASE_CASE.model_copy(update={"exclusions": ["cash"]})
    result = run_portfolio(_state(goal))

    assert [option.weights for option in result.options] == [{SYNTHETIC_SYMBOL: 1.0}]
    assert "Cash is excluded" in result.fallback_note


def test_excluding_everything_fails_with_a_reason():
    goal = BASE_CASE.model_copy(update={"exclusions": [SYNTHETIC_SYMBOL, CASH]})
    with pytest.raises(ValueError, match="nothing to hold"):
        run_portfolio(_state(goal))


# --- in the graph ----------------------------------------------------------------------


@pytest.fixture
def with_stubs(monkeypatch):
    monkeypatch.setenv("USE_STUBS", "1")
    monkeypatch.delenv("DATABASE_URL", raising=False)
    for cache in (get_settings, get_graph, get_store):
        cache.cache_clear()
    yield
    for cache in (get_settings, get_graph, get_store):
        cache.cache_clear()


def test_the_portfolio_stand_in_is_gone():
    assert not hasattr(stubs, "run_portfolio")


def test_a_run_uses_the_real_agent_even_with_stubs_on(with_stubs):
    run = start_run(BASE_CASE)

    assert run.stage == "awaiting_approval"
    candidates = run.strategy_candidates
    assert [_series_weight(option) for option in candidates.options] == [0.3, 0.6, 0.9]
    assert "Development stub" not in candidates.fallback_note
    assert candidates == run_portfolio(run.model_copy(update={"strategy_candidates": None}))


def test_portfolio_module_has_the_section_6_1_function():
    assert callable(portfolio.run_portfolio)
