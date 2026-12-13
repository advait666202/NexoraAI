"""Tests for nexora.engine.garch and simulate_with_volatility_path. Part C: Alex.

The GARCH tests fit a seeded synthetic GARCH(1,1) series with Student-t errors, so the
true parameters are known: omega 0.02, alpha 0.08, beta 0.90 (persistence 0.98), nu 6,
in percent units.
"""

import math
from types import SimpleNamespace

import numpy as np
import pytest

from nexora.engine.garch import (
    MIN_OBSERVATIONS,
    MODEL_CONSTANT,
    MODEL_GARCH,
    TRADING_DAYS_PER_YEAR,
    fit_garch,
    sample_volatility,
)
from nexora.engine.monte_carlo import simulate, simulate_with_volatility_path
from nexora.engine.tvm import future_value, real_value

PLAN = dict(pv=50_000.0, monthly=2_500.0, annual_rate=0.08, inflation=0.03, years=20, goal=1e6)


def garch_series(n: int, seed: int = 7, *, omega=0.02, alpha=0.08, beta=0.90, nu=6.0):
    """Simple daily returns (decimals) from a GARCH(1,1)-t process, started at its long run."""
    rng = np.random.default_rng(seed)
    variance = omega / (1 - alpha - beta)
    scale = math.sqrt((nu - 2) / nu)  # unit-variance t errors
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
def fit(returns):
    return fit_garch(returns)


# --- the fit ---------------------------------------------------------------------------


def test_fit_recovers_the_known_process(fit, returns):
    assert fit.model == MODEL_GARCH
    assert (fit.fallback, fit.fallback_reason) == (False, None)
    assert fit.observations == len(returns) == 1500
    assert fit.persistence == pytest.approx(0.98, abs=0.03)
    assert 3 < fit.degrees_of_freedom < 12
    assert set(fit.params) == {"mu", "omega", "alpha[1]", "beta[1]", "nu"}
    assert fit.persistence == pytest.approx(fit.params["alpha[1]"] + fit.params["beta[1]"])
    # Long-run volatility from the fit is close to the series' own volatility.
    assert fit.long_run_volatility == pytest.approx(fit.sample_volatility, abs=0.02)
    assert fit.sample_volatility == pytest.approx(sample_volatility(returns))


def test_fit_is_deterministic(returns, fit):
    assert fit_garch(returns) == fit


def test_long_run_volatility_is_the_unconditional_variance_annualised(fit):
    omega, persistence = fit.params["omega"], fit.persistence
    expected = math.sqrt(omega / (1 - persistence) * TRADING_DAYS_PER_YEAR) / 100
    assert fit.long_run_volatility == pytest.approx(expected)


def test_works_from_the_minimum_of_500_returns():
    fit = fit_garch(garch_series(MIN_OBSERVATIONS, seed=3))

    assert (fit.fallback, fit.observations) == (False, 500)


# --- the schedule: conditional years, then the long run --------------------------------


@pytest.mark.parametrize("years", [1, 2, 3])
def test_schedule_follows_the_forecast_then_holds_the_long_run(returns, years):
    fit = fit_garch(returns, conditional_years=years)
    window = years * 12
    schedule = fit.schedule(20 * 12)

    assert fit.conditional_years == years
    assert len(fit.monthly_volatility) == window
    assert schedule[:window] == list(fit.monthly_volatility)
    assert schedule[window:] == [fit.long_run_volatility] * (20 * 12 - window)


def test_schedule_mean_reverts_after_a_volatile_spell(returns):
    fit = fit_garch([*returns, 0.05, -0.06, 0.055, -0.05, 0.06])
    window = fit.schedule(36)

    assert fit.current_volatility > 2 * fit.long_run_volatility
    assert window[0] > window[1] > window[5] > fit.long_run_volatility
    assert all(a >= b for a, b in zip(window, window[1:], strict=False))
    assert window[23] == pytest.approx(fit.long_run_volatility, rel=0.01)


def test_schedule_shorter_than_the_window_and_invalid_lengths(fit):
    assert fit.schedule(3) == list(fit.monthly_volatility[:3])
    with pytest.raises(ValueError):
        fit.schedule(0)


@pytest.mark.parametrize("years", [0, 4])
def test_conditional_years_must_be_1_to_3(returns, years):
    with pytest.raises(ValueError, match="conditional_years"):
        fit_garch(returns, conditional_years=years)


# --- fallbacks, each with its reason ----------------------------------------------------


def _assert_constant(fit, values):
    sigma = sample_volatility(values)
    assert fit.model == MODEL_CONSTANT
    assert fit.fallback is True
    assert fit.current_volatility == fit.long_run_volatility == fit.sample_volatility == sigma
    assert (fit.persistence, fit.degrees_of_freedom, fit.params) == (None, None, {})
    assert fit.schedule(30) == [sigma] * 30


def test_falls_back_below_500_returns():
    values = garch_series(MIN_OBSERVATIONS - 1)
    fit = fit_garch(values)

    _assert_constant(fit, values)
    assert fit.fallback_reason == "Only 499 daily returns; GARCH needs at least 500."
    assert fit.observations == 499


def test_minimum_can_be_lowered_or_raised(returns):
    assert fit_garch(returns[:400], min_observations=300).fallback is False
    assert fit_garch(returns, min_observations=2000).fallback_reason == (
        "Only 1500 daily returns; GARCH needs at least 2000."
    )


def test_falls_back_when_the_returns_do_not_vary():
    values = [0.001] * 600
    fit = fit_garch(values)

    assert fit.fallback is True
    assert fit.fallback_reason == "The returns do not vary, so GARCH cannot be fitted."
    assert fit.current_volatility == 0.0


def _fake_arch(*, params=None, flag=0, variance=1.0, error=None):
    params = params or {"mu": 0.0, "omega": 0.02, "alpha[1]": 0.08, "beta[1]": 0.9, "nu": 6.0}
    forecast = SimpleNamespace(variance=SimpleNamespace(values=np.array([[variance]])))
    result = SimpleNamespace(params=params, convergence_flag=flag, forecast=lambda **_: forecast)

    def arch_model(*_args, **_kwargs):
        if error:
            raise error
        return SimpleNamespace(fit=lambda **_: result)

    return arch_model


@pytest.mark.parametrize(
    ("fake", "reason"),
    [
        (_fake_arch(error=RuntimeError("boom")), "GARCH fit failed (RuntimeError)."),
        (_fake_arch(flag=1), "The GARCH optimiser did not converge."),
        (
            _fake_arch(params={"omega": 0.02, "alpha[1]": 0.1, "beta[1]": 0.9, "nu": 5.0}),
            "The fitted GARCH is not stationary (alpha + beta = 1.000).",
        ),
        (
            _fake_arch(params={"omega": 0.0, "alpha[1]": 0.1, "beta[1]": 0.8, "nu": 5.0}),
            "The fitted GARCH is not stationary (alpha + beta = 0.900).",
        ),
        (
            _fake_arch(variance=math.nan),
            "The GARCH fit returned parameters that are not finite.",
        ),
    ],
)
def test_falls_back_when_the_fit_is_not_usable(monkeypatch, returns, fake, reason):
    monkeypatch.setattr("arch.arch_model", fake)
    fit = fit_garch(returns)

    _assert_constant(fit, returns)
    assert fit.fallback_reason == reason


@pytest.mark.parametrize(
    "values",
    [[], [0.01], [0.01, math.nan], [0.01, math.inf], [0.01, -1.0], [[0.01, 0.02]]],
)
def test_rejects_invalid_returns(values):
    with pytest.raises(ValueError):
        fit_garch(values)


# --- simulate_with_volatility_path -----------------------------------------------------


def test_a_constant_path_reproduces_simulate_exactly():
    expected = simulate(**PLAN, volatility=0.15)

    assert simulate_with_volatility_path(**PLAN, volatility_path=[0.15]) == expected
    assert simulate_with_volatility_path(**PLAN, volatility_path=[0.15] * 240) == expected


def test_the_last_value_of_a_short_path_carries_on():
    short = simulate_with_volatility_path(**PLAN, volatility_path=[0.3, 0.15])
    full = simulate_with_volatility_path(**PLAN, volatility_path=[0.3] + [0.15] * 239)

    assert short == full


def test_a_zero_path_is_the_deterministic_plan():
    result = simulate_with_volatility_path(**PLAN, volatility_path=[0.0, 0.0])
    nominal = future_value(PLAN["pv"], PLAN["monthly"], PLAN["annual_rate"], PLAN["years"])
    real = real_value(nominal, PLAN["inflation"], PLAN["years"])

    assert result.median_real == pytest.approx(real)
    assert result.percentiles_by_year[-1].p10 == pytest.approx(real)


def test_higher_early_volatility_widens_the_early_years_only(fit):
    calm = simulate_with_volatility_path(**PLAN, volatility_path=[0.10] * 24 + [0.15])
    stormy = simulate_with_volatility_path(**PLAN, volatility_path=[0.30] * 24 + [0.15])

    def spread(result, year):
        point = result.percentiles_by_year[year]
        return point.p90 - point.p10

    assert spread(stormy, 1) > 2 * spread(calm, 1)
    assert spread(stormy, 2) > spread(calm, 2)


def test_simulation_with_the_garch_schedule_is_seeded(fit):
    schedule = fit.schedule(PLAN["years"] * 12)
    first = simulate_with_volatility_path(**PLAN, volatility_path=schedule)

    assert simulate_with_volatility_path(**PLAN, volatility_path=schedule) == first
    assert simulate_with_volatility_path(**PLAN, volatility_path=schedule, seed=7) != first


@pytest.mark.parametrize("path", [[], [-0.1], [0.15, math.nan], [math.inf]])
def test_rejects_invalid_paths(path):
    with pytest.raises(ValueError, match="volatility_path"):
        simulate_with_volatility_path(**PLAN, volatility_path=path)
