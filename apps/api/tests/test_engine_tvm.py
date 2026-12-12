"""Tests for nexora.engine.tvm. Part C: Alex.

The base-case values are fixed regression tests from docs/Nexora_AI_Tech_Stack.md,
section 6.1. Do not loosen them: if one fails, the engine changed.
"""

import math

import numpy as np
import pytest

from nexora.engine import tvm
from nexora.engine.tvm import (
    future_value,
    goal_crossing_year,
    nominal_goal,
    real_value,
    required_monthly_saving,
    required_return,
    scenario_grid,
    sensitivity,
)

# Base case (section 6.1).
PV = 50_000.0
MONTHLY = 2_500.0
RATE = 0.08
YEARS = 20
INFLATION = 0.03
GOAL = 1_000_000.0


# --- base case: fixed regression values (rounded to the nearest dirham) -------------


def test_base_case_nominal_value_is_aed_1_718_891():
    assert round(future_value(PV, MONTHLY, RATE, YEARS)) == 1_718_891


def test_base_case_real_value_is_aed_951_708():
    nominal = future_value(PV, MONTHLY, RATE, YEARS)

    assert round(real_value(nominal, INFLATION, YEARS)) == 951_708


def test_base_case_required_saving_is_aed_2_648():
    assert round(required_monthly_saving(GOAL, PV, RATE, INFLATION, YEARS)) == 2_648


def test_base_case_required_return_is_8_37_percent():
    rate = required_return(GOAL, PV, MONTHLY, INFLATION, YEARS)

    assert round(rate * 100, 2) == 8.37


def test_base_case_nominal_goal_is_reached_at_month_177_about_year_14_8():
    year = goal_crossing_year(PV, MONTHLY, RATE, GOAL)

    assert year == 177 / 12  # end of month 177 = year 14.75
    assert round(year, 1) == 14.8


# --- future_value -------------------------------------------------------------------


def test_future_value_matches_month_by_month_balance():
    balance = PV
    for _ in range(YEARS * 12):
        balance = balance * (1 + RATE / 12) + MONTHLY

    assert future_value(PV, MONTHLY, RATE, YEARS) == pytest.approx(balance, rel=1e-12)


def test_future_value_at_zero_rate_is_the_sum_of_savings():
    assert future_value(PV, MONTHLY, 0.0, YEARS) == PV + MONTHLY * 240


def test_future_value_at_zero_years_is_today_savings():
    assert future_value(PV, MONTHLY, RATE, 0) == PV


def test_future_value_accepts_numpy_integer_years():
    assert future_value(PV, MONTHLY, RATE, np.int64(YEARS)) == future_value(
        PV, MONTHLY, RATE, YEARS
    )


@pytest.mark.parametrize(
    "args",
    [
        (-1.0, MONTHLY, RATE, YEARS),
        (PV, -1.0, RATE, YEARS),
        (PV, MONTHLY, -1.0, YEARS),
        (PV, MONTHLY, math.nan, YEARS),
        (math.inf, MONTHLY, RATE, YEARS),
        (PV, MONTHLY, RATE, -1),
        (PV, MONTHLY, RATE, 2.5),
        (PV, MONTHLY, RATE, True),
    ],
    ids=["neg-pv", "neg-monthly", "rate-minus-100", "nan-rate", "inf-pv", "neg-years",
         "fractional-years", "bool-years"],
)
def test_future_value_rejects_bad_input(args):
    with pytest.raises(ValueError):
        future_value(*args)


# --- real_value and nominal_goal ----------------------------------------------------


def test_real_value_accepts_fractional_years_and_zero_inflation():
    assert real_value(1_000.0, 0.0, 7.5) == 1_000.0
    assert real_value(1_030.0, 0.03, 1) == pytest.approx(1_000.0)
    assert real_value(1_000.0, 0.03, 0.5) == pytest.approx(1_000.0 / math.sqrt(1.03))


def test_nominal_goal_is_the_inverse_of_real_value():
    nominal = nominal_goal(GOAL, INFLATION, YEARS)

    assert nominal == pytest.approx(1_806_111.234669, rel=1e-12)
    assert real_value(nominal, INFLATION, YEARS) == pytest.approx(GOAL, rel=1e-12)


@pytest.mark.parametrize(
    "args", [(math.nan, 0.03, 1), (1.0, -1.0, 1), (1.0, 0.03, -1), (1.0, 0.03, math.inf)]
)
def test_real_value_rejects_bad_input(args):
    with pytest.raises(ValueError):
        real_value(*args)


def test_nominal_goal_rejects_a_negative_goal():
    with pytest.raises(ValueError):
        nominal_goal(-1.0, INFLATION, YEARS)


# --- required_monthly_saving --------------------------------------------------------


def test_required_saving_reaches_the_goal_exactly():
    saving = required_monthly_saving(GOAL, PV, RATE, INFLATION, YEARS)
    nominal = future_value(PV, saving, RATE, YEARS)

    assert real_value(nominal, INFLATION, YEARS) == pytest.approx(GOAL, rel=1e-12)


def test_required_saving_at_zero_rate_spreads_the_shortfall_evenly():
    saving = required_monthly_saving(120_000.0, 0.0, 0.0, 0.0, 10)

    assert saving == pytest.approx(1_000.0)


def test_required_saving_is_zero_when_savings_today_already_reach_the_goal():
    assert required_monthly_saving(GOAL, 5_000_000.0, RATE, INFLATION, YEARS) == 0.0


@pytest.mark.parametrize("years", [0, -1])
def test_required_saving_needs_at_least_one_year(years):
    with pytest.raises(ValueError):
        required_monthly_saving(GOAL, PV, RATE, INFLATION, years)


# --- required_return ----------------------------------------------------------------


def test_required_return_reaches_the_goal_exactly():
    rate = required_return(GOAL, PV, MONTHLY, INFLATION, YEARS)

    assert rate == pytest.approx(0.0836531632, abs=1e-9)
    nominal = future_value(PV, MONTHLY, rate, YEARS)
    assert real_value(nominal, INFLATION, YEARS) == pytest.approx(GOAL, rel=1e-9)


def test_required_return_can_be_negative_when_savings_cover_the_goal():
    rate = required_return(100_000.0, 200_000.0, 0.0, 0.0, 5)

    assert rate < 0
    assert future_value(200_000.0, 0.0, rate, 5) == pytest.approx(100_000.0, rel=1e-9)


def test_required_return_is_deterministic():
    first = required_return(GOAL, PV, MONTHLY, INFLATION, YEARS)

    assert all(required_return(GOAL, PV, MONTHLY, INFLATION, YEARS) == first for _ in range(5))


@pytest.mark.parametrize(
    "args",
    [
        (GOAL, 0.0, 0.0, INFLATION, YEARS),  # nothing saved at all
        (1e12, 1.0, 1.0, INFLATION, 1),  # out of reach even at +100% a year
        (GOAL, PV, MONTHLY, INFLATION, 0),  # no horizon
    ],
    ids=["nothing-saved", "unreachable", "zero-years"],
)
def test_required_return_rejects_impossible_plans(args):
    with pytest.raises(ValueError):
        required_return(*args)


# --- goal_crossing_year -------------------------------------------------------------


def test_goal_crossing_year_is_the_first_month_end_at_or_above_the_goal():
    year = goal_crossing_year(PV, MONTHLY, RATE, GOAL)
    months = round(year * 12)

    assert tvm._future_value_months(PV, MONTHLY, RATE, months) >= GOAL
    assert tvm._future_value_months(PV, MONTHLY, RATE, months - 1) < GOAL


def test_goal_crossing_year_is_zero_when_already_reached():
    assert goal_crossing_year(GOAL, 0.0, RATE, GOAL) == 0.0


def test_goal_crossing_year_at_zero_rate():
    assert goal_crossing_year(0.0, 1_000.0, 0.0, 12_000.0) == 1.0


def test_goal_crossing_year_is_none_when_not_reached_in_time():
    assert goal_crossing_year(0.0, 0.0, RATE, GOAL) is None
    assert goal_crossing_year(PV, MONTHLY, RATE, GOAL, max_years=10) is None


# --- scenario_grid ------------------------------------------------------------------


def test_scenario_grid_covers_every_pair_in_order_and_matches_the_base_case():
    cells = scenario_grid(PV, YEARS, INFLATION, GOAL, [0.06, 0.08], [2_500.0, 3_000.0])

    assert [(c.annual_rate, c.monthly_saving) for c in cells] == [
        (0.06, 2_500.0),
        (0.06, 3_000.0),
        (0.08, 2_500.0),
        (0.08, 3_000.0),
    ]
    base = cells[2]
    assert round(base.nominal_value) == 1_718_891
    assert round(base.real_value) == 951_708
    assert base.reaches_goal_real is False
    assert cells[3].reaches_goal_real is True


def test_scenario_grid_rejects_empty_lists():
    with pytest.raises(ValueError):
        scenario_grid(PV, YEARS, INFLATION, GOAL, [], [MONTHLY])
    with pytest.raises(ValueError):
        scenario_grid(PV, YEARS, INFLATION, GOAL, [RATE], [])


# --- sensitivity --------------------------------------------------------------------


def test_sensitivity_moves_one_input_at_a_time_around_the_base_case():
    rows = {row.variable: row for row in sensitivity(PV, MONTHLY, RATE, INFLATION, YEARS)}

    assert list(rows) == ["annual_rate", "inflation", "monthly_saving", "years"]
    for row in rows.values():
        assert round(row.base_real_value) == 951_708
    assert rows["annual_rate"].low_real_value < 951_708 < rows["annual_rate"].high_real_value
    assert rows["inflation"].low_real_value > 951_708 > rows["inflation"].high_real_value
    assert rows["monthly_saving"].low_real_value < 951_708 < rows["monthly_saving"].high_real_value
    assert rows["years"].low_real_value < 951_708 < rows["years"].high_real_value
    assert (rows["annual_rate"].low_input, rows["annual_rate"].high_input) == pytest.approx(
        (0.07, 0.09)
    )
    assert (rows["years"].low_input, rows["years"].high_input) == (18, 22)


def test_sensitivity_high_values_match_direct_engine_calls():
    rows = {row.variable: row for row in sensitivity(PV, MONTHLY, RATE, INFLATION, YEARS)}

    expected = real_value(future_value(PV, MONTHLY + 500, RATE, YEARS), INFLATION, YEARS)
    assert rows["monthly_saving"].high_real_value == expected


def test_sensitivity_clips_moves_that_would_be_invalid():
    rows = {row.variable: row for row in sensitivity(PV, 100.0, RATE, INFLATION, 1)}

    assert rows["monthly_saving"].low_input == 0.0
    assert rows["years"].low_input == 1


def test_sensitivity_rejects_negative_shifts():
    with pytest.raises(ValueError):
        sensitivity(PV, MONTHLY, RATE, INFLATION, YEARS, rate_shift=-0.01)
