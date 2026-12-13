"""Tests for nexora.engine.risk and the Quantitative Risk agent (agents/risk.py). Part C: Alex."""

import math
from datetime import UTC, date, datetime

import numpy as np
import pytest
from scipy.stats import norm

from nexora.agents.risk import run_risk
from nexora.engine.garch import MODEL_CONSTANT, MODEL_GARCH, fit_garch
from nexora.engine.monte_carlo import simulate, simulate_with_volatility_path
from nexora.engine.risk import daily_cvar, max_drawdown, measure_risk, one_year_loss
from nexora.plan import planning_assumptions
from nexora.schemas import Goal, MarketResearch, PriceSeries, RiskMetrics, RunState

NOW = datetime(2026, 12, 13, 8, 0, tzinfo=UTC)
FIT_END = date(2026, 12, 11)
PLAN = dict(pv=50_000.0, monthly=2_500.0, annual_rate=0.08, inflation=0.03, years=20, goal=1e6)
GOAL = Goal(
    goal_type="retirement",
    target_amount=1_000_000,
    years=20,
    current_savings=50_000,
    monthly_saving=2_500,
    risk_comfort="balanced",
)
RISK_IDS = ["risk:volatility_model", "risk:var_1y_95", "risk:cvar_1y_95", "risk:max_drawdown"]
GARCH_IDS = [*RISK_IDS, "risk:baseline"]


def garch_series(n: int, seed: int = 7, *, omega=0.02, alpha=0.08, beta=0.90, nu=6.0):
    """Simple daily returns from a GARCH(1,1)-t process (percent-unit parameters)."""
    rng = np.random.default_rng(seed)
    variance = omega / (1 - alpha - beta)
    scale = math.sqrt((nu - 2) / nu)
    returns = []
    for _ in range(n):
        shock = math.sqrt(variance) * rng.standard_t(nu) * scale
        returns.append((0.03 + shock) / 100)
        variance = omega + alpha * shock**2 + beta * variance
    return returns


@pytest.fixture(scope="module")
def returns():
    return garch_series(1500)


@pytest.fixture(scope="module")
def metrics(returns):
    return measure_risk(returns, **PLAN, series="FADGI", fit_end=FIT_END, now=NOW)


# --- historical measures -----------------------------------------------------------------


def test_max_drawdown_is_the_largest_fall_from_a_peak():
    assert max_drawdown([0.1, -0.5, 0.2]) == pytest.approx(0.5)
    assert max_drawdown([-0.2, 0.1]) == pytest.approx(0.2)  # the starting value is a peak
    assert max_drawdown([0.01, 0.02, 0.03]) == 0.0


def test_daily_cvar_averages_the_worst_5_percent_of_days():
    values = [-k / 1000 for k in range(1, 21)] + [0.01] * 80

    assert daily_cvar(values) == pytest.approx(0.018)
    assert daily_cvar([0.01] * 100) == 0.0


# --- 1-year VaR and CVaR -----------------------------------------------------------------


def test_one_year_loss_matches_the_lognormal_closed_form():
    sigma, rate = 0.15, 0.08
    var, cvar = one_year_loss(rate, [sigma])
    mu_year = 12 * math.log(1 + rate / 12) - 0.5 * sigma**2
    expected_var = -math.expm1(mu_year + sigma * norm.ppf(0.05))

    assert var == pytest.approx(expected_var, abs=0.005)
    assert cvar > var


def test_one_year_loss_at_zero_volatility_is_the_certain_return():
    assert one_year_loss(0.08, [0.0]) == (0.0, 0.0)
    loss = -((1 - 0.02 / 12) ** 12 - 1)
    assert one_year_loss(-0.02, [0.0]) == pytest.approx((loss, loss))


def test_one_year_loss_uses_only_the_first_12_months_and_is_seeded():
    path = [0.3] * 12 + [0.05] * 228

    assert one_year_loss(0.08, path) == one_year_loss(0.08, [0.3])
    assert one_year_loss(0.08, [0.3], seed=7) != one_year_loss(0.08, [0.3])
    assert one_year_loss(0.08, [0.3])[0] > one_year_loss(0.08, [0.15])[0]
    with pytest.raises(ValueError, match="volatility_path"):
        one_year_loss(0.08, [])


# --- measure_risk with GARCH -------------------------------------------------------------


def test_garch_risk_metrics(metrics, returns):
    fit = fit_garch(returns)
    model = metrics.volatility_model

    assert isinstance(metrics, RiskMetrics)
    assert (model.model, model.fallback, model.fallback_reason) == (MODEL_GARCH, False, None)
    assert (model.series, model.observations, model.fit_end) == ("FADGI", 1500, FIT_END)
    assert model.current_volatility == metrics.garch_volatility == fit.current_volatility
    assert model.long_run_volatility == fit.long_run_volatility
    assert (model.conditional_years, model.persistence) == (2, fit.persistence)
    assert model.degrees_of_freedom == fit.degrees_of_freedom
    assert metrics.annual_volatility == fit.sample_volatility
    assert metrics.fallback_note is None
    assert 0 < metrics.max_drawdown <= 1
    assert metrics.max_drawdown == pytest.approx(max_drawdown(returns))
    assert metrics.cvar_95 == pytest.approx(daily_cvar(returns))
    assert 0 < metrics.var_1y_95 < metrics.cvar_1y_95 < 1


def test_simulation_uses_the_garch_schedule(metrics, returns):
    schedule = fit_garch(returns).schedule(PLAN["years"] * 12)
    expected = simulate_with_volatility_path(**PLAN, volatility_path=schedule)

    assert (metrics.p_goal_real, metrics.p_goal_nominal) == (
        expected.p_goal_real,
        expected.p_goal_nominal,
    )
    assert metrics.percentiles == expected.percentiles_by_year
    assert metrics.volatility_used == pytest.approx(math.sqrt(np.mean(np.square(schedule))))
    assert (metrics.var_1y_95, metrics.cvar_1y_95) == one_year_loss(0.08, schedule)


def test_constant_volatility_baseline_is_returned_too(metrics, returns):
    baseline = simulate(**PLAN, volatility=fit_garch(returns).sample_volatility)

    assert metrics.baseline == baseline


def test_every_risk_figure_has_engine_evidence(metrics):
    records = metrics.volatility_model.evidence

    assert [record.source_id for record in records] == GARCH_IDS
    for record in records:
        assert record.publisher == "Nexora AI"
        assert record.source_name.startswith("Nexora engine")
        assert record.url is None  # computed by the engine, not fetched
        assert record.retrieved_at == NOW
    model, var, cvar, drawdown, baseline = records
    assert "GARCH(1,1) with Student-t errors fitted on 1500 daily returns of FADGI" in model.claim
    assert "up to 2026-12-11" in model.claim and "first 2 simulated years" in model.claim
    assert (model.data_date, drawdown.data_date) == (FIT_END, FIT_END)
    assert f"{metrics.var_1y_95:.1%}" in var.claim
    assert f"{metrics.cvar_1y_95:.1%}" in cvar.claim
    assert f"{metrics.max_drawdown:.1%}" in drawdown.claim
    assert f"{metrics.p_goal_real:.1%}" in baseline.claim
    assert f"{metrics.baseline.p_goal_real:.1%}" in baseline.claim


def test_measure_risk_is_seeded(metrics, returns):
    again = measure_risk(returns, **PLAN, series="FADGI", fit_end=FIT_END, now=NOW)
    other = measure_risk(returns, **PLAN, series="FADGI", fit_end=FIT_END, now=NOW, seed=7)

    assert again == metrics
    assert other.p_goal_real != metrics.p_goal_real
    assert other.var_1y_95 != metrics.var_1y_95


def test_conditional_years_reach_the_model(returns):
    one = measure_risk(returns, **PLAN, conditional_years=1, now=NOW)

    assert one.volatility_model.conditional_years == 1
    assert "first 1 simulated years" in one.volatility_model.evidence[0].claim


def test_results_round_trip_through_json(metrics):
    assert RiskMetrics.model_validate_json(metrics.model_dump_json()) == metrics


# --- measure_risk fallback ----------------------------------------------------------------


def test_short_history_falls_back_with_its_reason(returns):
    short = returns[:320]
    metrics = measure_risk(short, **PLAN, series="EMAAR", fit_end=FIT_END, now=NOW)
    model = metrics.volatility_model
    expected = simulate(**PLAN, volatility=metrics.annual_volatility)

    assert (model.model, model.fallback) == (MODEL_CONSTANT, True)
    assert model.fallback_reason == "Only 320 daily returns; GARCH needs at least 500."
    assert metrics.fallback_note == (
        "Only 320 daily returns; GARCH needs at least 500. Historical volatility used."
    )
    assert metrics.garch_volatility is None
    assert model.current_volatility == model.long_run_volatility == metrics.annual_volatility
    assert metrics.volatility_used == pytest.approx(metrics.annual_volatility)
    assert (model.persistence, model.degrees_of_freedom) == (None, None)
    assert metrics.baseline is None  # the model already is the constant baseline
    assert metrics.p_goal_real == expected.p_goal_real
    assert metrics.percentiles == expected.percentiles_by_year
    assert "Constant volatility" in model.evidence[0].claim
    assert "Only 320 daily returns" in model.evidence[0].claim
    assert [record.source_id for record in model.evidence] == RISK_IDS


def test_rejects_invalid_returns_and_plans(returns):
    with pytest.raises(ValueError):
        measure_risk([0.01], **PLAN)
    with pytest.raises(ValueError):
        measure_risk(returns, **{**PLAN, "years": 0})


# --- the Quantitative Risk agent ---------------------------------------------------------


def _series(symbol: str, count: int, seed: int = 7) -> PriceSeries:
    return PriceSeries(
        symbol=symbol,
        last_price=10.0,
        data_date=FIT_END,
        daily_returns=garch_series(count, seed=seed),
    )


def _state(*, benchmarks=(), assets=()) -> RunState:
    return RunState(
        run_id="r1",
        goal=GOAL,
        market_research=MarketResearch(benchmarks=list(benchmarks), assets=list(assets)),
    )


def test_agent_uses_the_longest_series_and_the_plan():
    state = _state(benchmarks=[_series("FADGI", 500)], assets=[_series("EMAAR", 300, seed=3)])
    metrics = run_risk(state)
    assumptions = planning_assumptions(GOAL)
    expected = measure_risk(
        state.market_research.benchmarks[0].daily_returns,
        pv=50_000,
        monthly=2_500,
        annual_rate=assumptions.annual_rate,
        inflation=assumptions.inflation,
        years=20,
        goal=1_000_000,
        series="FADGI",
        fit_end=FIT_END,
        now=metrics.volatility_model.evidence[0].retrieved_at,
    )

    assert metrics == expected
    assert metrics.volatility_model.fallback is False


def test_agent_prefers_benchmarks_on_a_tie_and_falls_back_to_assets():
    tie = _state(benchmarks=[_series("FADGI", 300)], assets=[_series("EMAAR", 300, seed=3)])
    only_assets = _state(assets=[_series("EMAAR", 300, seed=3), _series("ALDAR", 40)])

    assert run_risk(tie).volatility_model.series == "FADGI"
    assert run_risk(only_assets).volatility_model.series == "EMAAR"


@pytest.mark.parametrize(
    "state",
    [
        RunState(run_id="r1", goal=GOAL),
        _state(),
        _state(assets=[PriceSeries(symbol="X", last_price=1.0, data_date=FIT_END)]),
    ],
)
def test_agent_needs_price_history(state):
    with pytest.raises(ValueError, match="No price history"):
        run_risk(state)


def test_run_evidence_includes_the_risk_records():
    state = _state(benchmarks=[_series("FADGI", 500)])
    state = state.model_copy(update={"risk_metrics": run_risk(state)})

    assert [record.source_id for record in state.all_evidence()] == GARCH_IDS
