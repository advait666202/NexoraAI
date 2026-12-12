"""Tests for nexora.engine.monte_carlo. Part C: Alex.

Base-case values are fixed regression tests from docs/Nexora_AI_Tech_Stack.md,
section 6.1: at 15% volatility, 10,000 paths, seed 42, P(real goal) is about
36% and P(nominal goal) is about 82%, and a run finishes in under 2 seconds.
"""

import math
import time

import numpy as np
import pytest

from nexora.engine.monte_carlo import simulate
from nexora.engine.tvm import future_value, real_value
from nexora.schemas import MonteCarloResult

# Base case (section 6.1).
PV = 50_000.0
MONTHLY = 2_500.0
RATE = 0.08
INFLATION = 0.03
YEARS = 20
VOLATILITY = 0.15
GOAL = 1_000_000.0


# --- base case: fixed regression tests ----------------------------------------------


def test_base_case_probabilities_match_about_36_percent_real_and_82_percent_nominal():
    result = simulate(PV, MONTHLY, RATE, INFLATION, YEARS, VOLATILITY, GOAL)

    assert isinstance(result, MonteCarloResult)
    assert 0.34 <= result.p_goal_real <= 0.38
    assert 0.80 <= result.p_goal_nominal <= 0.84
    assert round(result.p_goal_real * 100) == 36
    assert round(result.p_goal_nominal * 100) == 82
    assert result.p_goal_real == pytest.approx(0.3603, abs=1e-4)
    assert result.p_goal_nominal == pytest.approx(0.8183, abs=1e-4)


def test_base_case_mean_tracks_deterministic_real_value_and_exceeds_median():
    result = simulate(PV, MONTHLY, RATE, INFLATION, YEARS, VOLATILITY, GOAL)
    deterministic_real = real_value(future_value(PV, MONTHLY, RATE, YEARS), INFLATION, YEARS)

    assert result.mean_real == pytest.approx(deterministic_real, rel=0.02)
    assert result.median_real < result.mean_real  # lognormal wealth is right-skewed


def test_base_case_10_000_paths_runs_under_two_seconds():
    start = time.perf_counter()
    result = simulate(PV, MONTHLY, RATE, INFLATION, YEARS, VOLATILITY, GOAL)
    elapsed = time.perf_counter() - start

    assert elapsed < 2.0
    assert len(result.percentiles_by_year) == YEARS + 1


# --- determinism and seeding --------------------------------------------------------


def test_same_seed_is_bit_for_bit_deterministic():
    first = simulate(PV, MONTHLY, RATE, INFLATION, YEARS, VOLATILITY, GOAL, seed=42)
    second = simulate(PV, MONTHLY, RATE, INFLATION, YEARS, VOLATILITY, GOAL, seed=42)

    assert first == second


def test_different_seed_changes_draws_but_stays_near_base_case():
    seed_42 = simulate(PV, MONTHLY, RATE, INFLATION, YEARS, VOLATILITY, GOAL, seed=42)
    seed_99 = simulate(PV, MONTHLY, RATE, INFLATION, YEARS, VOLATILITY, GOAL, seed=99)

    assert seed_99.mean_real != seed_42.mean_real
    assert 0.34 <= seed_99.p_goal_real <= 0.38
    assert 0.80 <= seed_99.p_goal_nominal <= 0.84


# --- zero volatility matches TVM exactly --------------------------------------------


def test_zero_volatility_reproduces_tvm_for_every_year():
    result = simulate(
        PV, MONTHLY, RATE, INFLATION, YEARS, volatility=0.0, goal=GOAL, paths=100, seed=42
    )

    assert result.p_goal_nominal == 1.0  # AED 1,718,891 >= AED 1,000,000
    assert result.p_goal_real == 0.0  # AED 951,708 < AED 1,000,000

    for yp in result.percentiles_by_year:
        expected_real = real_value(future_value(PV, MONTHLY, RATE, yp.year), INFLATION, yp.year)
        for val in (yp.p10, yp.p25, yp.p50, yp.p75, yp.p90):
            assert val == pytest.approx(expected_real, rel=1e-12)

    expected_final = real_value(future_value(PV, MONTHLY, RATE, YEARS), INFLATION, YEARS)
    assert result.mean_real == pytest.approx(expected_final, rel=1e-12)
    assert result.median_real == pytest.approx(expected_final, rel=1e-12)


# --- percentiles structure and schema round-trip ------------------------------------


def test_percentiles_cover_every_year_and_are_ordered():
    result = simulate(PV, MONTHLY, RATE, INFLATION, YEARS, VOLATILITY, GOAL)

    assert [yp.year for yp in result.percentiles_by_year] == list(range(YEARS + 1))

    year_zero = result.percentiles_by_year[0]
    assert (year_zero.p10, year_zero.p25, year_zero.p50, year_zero.p75, year_zero.p90) == (
        PV,
        PV,
        PV,
        PV,
        PV,
    )

    for yp in result.percentiles_by_year:
        assert yp.p10 <= yp.p25 <= yp.p50 <= yp.p75 <= yp.p90

    assert result.percentiles_by_year[-1].p50 == result.median_real
    assert MonteCarloResult.model_validate_json(result.model_dump_json()) == result


# --- economic monotonicity ----------------------------------------------------------


def test_higher_monthly_saving_raises_goal_probability_and_median():
    base = simulate(PV, MONTHLY, RATE, INFLATION, YEARS, VOLATILITY, GOAL)
    higher = simulate(PV, MONTHLY + 500.0, RATE, INFLATION, YEARS, VOLATILITY, GOAL)

    assert higher.p_goal_real > base.p_goal_real
    assert higher.p_goal_nominal > base.p_goal_nominal
    assert higher.median_real > base.median_real


def test_higher_inflation_lowers_real_probability_without_changing_nominal():
    low_infl = simulate(PV, MONTHLY, RATE, 0.01, YEARS, VOLATILITY, GOAL)
    high_infl = simulate(PV, MONTHLY, RATE, 0.05, YEARS, VOLATILITY, GOAL)

    assert high_infl.p_goal_nominal == low_infl.p_goal_nominal
    assert high_infl.p_goal_real < low_infl.p_goal_real
    assert high_infl.mean_real < low_infl.mean_real


def test_higher_return_and_lower_goal_raise_real_probability():
    base = simulate(PV, MONTHLY, RATE, INFLATION, YEARS, VOLATILITY, GOAL)
    higher_return = simulate(PV, MONTHLY, RATE + 0.02, INFLATION, YEARS, VOLATILITY, GOAL)
    lower_goal = simulate(PV, MONTHLY, RATE, INFLATION, YEARS, VOLATILITY, GOAL * 0.8)

    assert higher_return.p_goal_real > base.p_goal_real
    assert lower_goal.p_goal_real > base.p_goal_real


def test_accepts_numpy_integer_arguments():
    native = simulate(PV, MONTHLY, RATE, INFLATION, YEARS, VOLATILITY, GOAL, paths=500, seed=7)
    numpy_ints = simulate(
        PV,
        MONTHLY,
        RATE,
        INFLATION,
        np.int64(YEARS),
        VOLATILITY,
        GOAL,
        paths=np.int64(500),
        seed=np.int64(7),
    )

    assert numpy_ints == native


# --- input validation ---------------------------------------------------------------


@pytest.mark.parametrize(
    "kwargs",
    [
        {"pv": -1.0},
        {"pv": math.nan},
        {"monthly": -1.0},
        {"annual_rate": -1.0},
        {"annual_rate": math.inf},
        {"inflation": -1.0},
        {"years": 0},
        {"years": 51},
        {"years": 2.5},
        {"years": True},
        {"volatility": -0.01},
        {"volatility": math.nan},
        {"goal": 0.0},
        {"goal": -100.0},
        {"paths": 0},
        {"paths": True},
        {"seed": -1},
        {"seed": False},
    ],
    ids=[
        "neg-pv",
        "nan-pv",
        "neg-monthly",
        "rate-minus-100",
        "inf-rate",
        "inflation-minus-100",
        "zero-years",
        "years-over-50",
        "fractional-years",
        "bool-years",
        "neg-vol",
        "nan-vol",
        "zero-goal",
        "neg-goal",
        "zero-paths",
        "bool-paths",
        "neg-seed",
        "bool-seed",
    ],
)
def test_simulate_rejects_bad_input(kwargs):
    params = {
        "pv": PV,
        "monthly": MONTHLY,
        "annual_rate": RATE,
        "inflation": INFLATION,
        "years": YEARS,
        "volatility": VOLATILITY,
        "goal": GOAL,
        "paths": 100,
        "seed": 42,
        **kwargs,
    }
    with pytest.raises(ValueError):
        simulate(**params)
