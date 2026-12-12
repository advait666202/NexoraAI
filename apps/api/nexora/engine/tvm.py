"""Time value of money. Part C: Alex. Also used by POST /api/v1/plan/preview.

Conventions (docs/Nexora_AI_Tech_Stack.md, section 6.1):

- Money is in AED. Rates are annual decimals (0.08 = 8% a year).
- Returns compound monthly: the monthly rate is ``annual_rate / 12``.
- Monthly savings are paid at the **end** of every month (an ordinary annuity).
- Inflation compounds once a year: AED 1 in ``years`` years is worth
  ``1 / (1 + inflation) ** years`` in today's money.
- Years are whole years unless a docstring says otherwise.

Every function here is deterministic and pure: same inputs, same output, no
randomness, no I/O and no LLM. Results are not rounded; rounding to the dirham
is left to whoever displays them.

Base case (section 6.1), reproduced by tests/test_engine_tvm.py: AED 50,000
today, AED 2,500 a month, 8% a year, 20 years, 3% inflation, goal AED 1,000,000
in today's money gives a nominal value of AED 1,718,891, a real value of
AED 951,708, a required saving of AED 2,648 a month, a required return of
8.37% a year, and the nominal goal is first reached at the end of month 177
(year 14.75, "about 14.8").
"""

from __future__ import annotations

import math
import numbers
from collections.abc import Sequence
from dataclasses import dataclass

from scipy.optimize import brentq

MONTHS_PER_YEAR = 12

# Search range for required_return(), in annual decimals: -99% to +100% a year.
REQUIRED_RETURN_BOUNDS: tuple[float, float] = (-0.99, 1.0)
REQUIRED_RETURN_TOLERANCE = 1e-12

# Default search horizon for goal_crossing_year(), in years.
DEFAULT_MAX_CROSSING_YEARS = 100


# --- validation helpers ------------------------------------------------------------


def _check_amount(name: str, value: float) -> None:
    """Raise ValueError unless value is a finite, non-negative AED amount."""
    if not math.isfinite(value) or value < 0:
        raise ValueError(f"{name} must be a finite amount in AED, 0 or more (got {value!r})")


def _check_annual_rate(name: str, value: float) -> None:
    """Raise ValueError unless value is a finite annual decimal rate above -100%."""
    if not math.isfinite(value) or value <= -1:
        raise ValueError(f"{name} must be a finite annual decimal above -1 (got {value!r})")


def _check_years(value: int) -> None:
    """Raise ValueError unless value is a whole number of years, 0 or more."""
    if isinstance(value, bool) or not isinstance(value, numbers.Integral) or value < 0:
        raise ValueError(f"years must be a whole number of years, 0 or more (got {value!r})")


def _future_value_months(pv: float, monthly: float, annual_rate: float, months: int) -> float:
    """Nominal value in AED after ``months`` months. Inputs are assumed already checked."""
    monthly_rate = annual_rate / MONTHS_PER_YEAR
    if monthly_rate == 0:
        return pv + monthly * months
    growth = (1 + monthly_rate) ** months
    return pv * growth + monthly * (growth - 1) / monthly_rate


def _annuity_factor(annual_rate: float, months: int) -> float:
    """Value in AED after ``months`` months of AED 1 paid at the end of every month."""
    return _future_value_months(0.0, 1.0, annual_rate, months)


# --- core functions ----------------------------------------------------------------


def future_value(pv: float, monthly: float, annual_rate: float, years: int) -> float:
    """Nominal value of the plan at the horizon, in AED (not adjusted for inflation).

    Args:
        pv: Savings invested today, in AED.
        monthly: Amount added at the end of every month, in AED.
        annual_rate: Expected return, annual decimal (0.08 = 8% a year), compounded
            monthly at ``annual_rate / 12``.
        years: Horizon in whole years.

    Returns:
        ``pv * (1 + i) ** n + monthly * ((1 + i) ** n - 1) / i`` in AED, with
        ``i = annual_rate / 12`` and ``n = 12 * years`` (``pv + monthly * n`` when i = 0).

    Raises:
        ValueError: on a negative or non-finite amount, a rate at or below -100%,
            or years that are not a whole number of years, 0 or more.
    """
    _check_amount("pv", pv)
    _check_amount("monthly", monthly)
    _check_annual_rate("annual_rate", annual_rate)
    _check_years(years)
    return _future_value_months(pv, monthly, annual_rate, int(years) * MONTHS_PER_YEAR)


def real_value(nominal: float, inflation: float, years: float) -> float:
    """Value of a future nominal amount in today's money, in AED.

    Args:
        nominal: Amount at the horizon, in AED (nominal, i.e. future money).
        inflation: Annual inflation, decimal (0.03 = 3% a year), compounded yearly.
        years: Years from today; may be fractional (e.g. 14.75).

    Returns:
        ``nominal / (1 + inflation) ** years``, in AED of today.

    Raises:
        ValueError: on a non-finite nominal amount, inflation at or below -100%,
            or negative or non-finite years.
    """
    if not math.isfinite(nominal):
        raise ValueError(f"nominal must be a finite amount in AED (got {nominal!r})")
    _check_annual_rate("inflation", inflation)
    if not math.isfinite(years) or years < 0:
        raise ValueError(f"years must be finite and 0 or more (got {years!r})")
    return nominal / (1 + inflation) ** years


def nominal_goal(goal_real: float, inflation: float, years: float) -> float:
    """Goal in future (nominal) AED that matches ``goal_real`` in today's money.

    Args:
        goal_real: Goal in AED, in today's money.
        inflation: Annual inflation, decimal, compounded yearly.
        years: Years from today; may be fractional.

    Returns:
        ``goal_real * (1 + inflation) ** years``, in nominal AED at the horizon.

    Raises:
        ValueError: on a negative or non-finite goal, inflation at or below -100%,
            or negative or non-finite years.
    """
    _check_amount("goal_real", goal_real)
    _check_annual_rate("inflation", inflation)
    if not math.isfinite(years) or years < 0:
        raise ValueError(f"years must be finite and 0 or more (got {years!r})")
    return goal_real * (1 + inflation) ** years


def required_monthly_saving(
    goal_real: float, pv: float, annual_rate: float, inflation: float, years: int
) -> float:
    """Monthly saving needed to reach a goal stated in today's money, in AED a month.

    Args:
        goal_real: Goal in AED, in today's money.
        pv: Savings invested today, in AED.
        annual_rate: Expected return, annual decimal, compounded monthly.
        inflation: Annual inflation, decimal, compounded yearly.
        years: Horizon in whole years, at least 1.

    Returns:
        The end-of-month saving, in AED, that makes the nominal value at the horizon
        equal ``goal_real * (1 + inflation) ** years``. Returns 0.0 when ``pv``
        alone already reaches the goal (the engine never suggests saving less than 0).

    Raises:
        ValueError: on invalid amounts or rates, or years below 1.
    """
    _check_amount("pv", pv)
    _check_annual_rate("annual_rate", annual_rate)
    _check_years(years)
    if years < 1:
        raise ValueError("years must be at least 1 to spread the saving over months")
    target = nominal_goal(goal_real, inflation, years)
    months = years * MONTHS_PER_YEAR
    shortfall = target - _future_value_months(pv, 0.0, annual_rate, months)
    if shortfall <= 0:
        return 0.0
    return shortfall / _annuity_factor(annual_rate, months)


def required_return(
    goal_real: float, pv: float, monthly: float, inflation: float, years: int
) -> float:
    """Annual return needed to reach a goal stated in today's money, as a decimal.

    Solves ``future_value(pv, monthly, r, years) == goal_real * (1 + inflation) ** years``
    for r with Brent's method (scipy.optimize.brentq). The future value rises with r,
    so the answer is unique.

    Args:
        goal_real: Goal in AED, in today's money.
        pv: Savings invested today, in AED.
        monthly: Amount added at the end of every month, in AED.
        inflation: Annual inflation, decimal, compounded yearly.
        years: Horizon in whole years, at least 1.

    Returns:
        The annual return as a decimal (0.0837 = 8.37% a year), compounded monthly.
        It can be negative when the savings alone more than cover the goal.

    Raises:
        ValueError: on invalid inputs, when pv and monthly are both 0, or when no
            return between -99% and +100% a year reaches the goal.
    """
    _check_amount("pv", pv)
    _check_amount("monthly", monthly)
    _check_years(years)
    if years < 1:
        raise ValueError("years must be at least 1")
    if pv == 0 and monthly == 0:
        raise ValueError("pv and monthly are both 0: no return can reach the goal")
    target = nominal_goal(goal_real, inflation, years)
    months = years * MONTHS_PER_YEAR

    def gap(rate: float) -> float:
        return _future_value_months(pv, monthly, rate, months) - target

    low, high = REQUIRED_RETURN_BOUNDS
    gap_low, gap_high = gap(low), gap(high)
    if gap_low == 0:
        return low
    if gap_high == 0:
        return high
    if gap_low > 0 or gap_high < 0:
        raise ValueError(
            "no annual return between -99% and +100% reaches the goal with these savings"
        )
    return float(brentq(gap, low, high, xtol=REQUIRED_RETURN_TOLERANCE, maxiter=500))


def goal_crossing_year(
    pv: float,
    monthly: float,
    annual_rate: float,
    goal: float,
    max_years: int = DEFAULT_MAX_CROSSING_YEARS,
) -> float | None:
    """When the plan first reaches a nominal goal, in years from today.

    The balance only changes at month-ends (growth, then the saving), so the goal
    is first reached at the end of a whole month. The answer is that month / 12.

    Args:
        pv: Savings invested today, in AED.
        monthly: Amount added at the end of every month, in AED.
        annual_rate: Expected return, annual decimal, compounded monthly.
        goal: Goal in nominal AED (not adjusted for inflation).
        max_years: Longest horizon searched, in whole years.

    Returns:
        Years from today as a decimal, in steps of one month (177 months = 14.75),
        0.0 if ``pv`` already reaches the goal, or None if the goal is not reached
        within ``max_years``.

    Raises:
        ValueError: on invalid amounts, rates or max_years.
    """
    _check_amount("pv", pv)
    _check_amount("monthly", monthly)
    _check_amount("goal", goal)
    _check_annual_rate("annual_rate", annual_rate)
    _check_years(max_years)
    if pv >= goal:
        return 0.0
    for month in range(1, max_years * MONTHS_PER_YEAR + 1):
        if _future_value_months(pv, monthly, annual_rate, month) >= goal:
            return month / MONTHS_PER_YEAR
    return None


# --- scenarios and sensitivity -----------------------------------------------------


@dataclass(frozen=True)
class ScenarioCell:
    """One cell of scenario_grid(). Money in AED, rates as annual decimals."""

    annual_rate: float
    monthly_saving: float
    nominal_value: float
    real_value: float
    reaches_goal_real: bool


@dataclass(frozen=True)
class SensitivityRow:
    """How the real value at the horizon moves when one input moves. Money in AED.

    ``low_input`` and ``high_input`` are in the unit of ``variable``: annual decimals
    for "annual_rate" and "inflation", AED a month for "monthly_saving", whole
    years for "years".
    """

    variable: str
    base_input: float
    low_input: float
    high_input: float
    base_real_value: float
    low_real_value: float
    high_real_value: float


def scenario_grid(
    pv: float,
    years: int,
    inflation: float,
    goal_real: float,
    annual_rates: Sequence[float],
    monthly_savings: Sequence[float],
) -> list[ScenarioCell]:
    """Nominal and real value at the horizon for every return and monthly saving pair.

    Args:
        pv: Savings invested today, in AED.
        years: Horizon in whole years.
        inflation: Annual inflation, decimal, compounded yearly.
        goal_real: Goal in AED, in today's money.
        annual_rates: Returns to try, annual decimals (e.g. [0.04, 0.06, 0.08]).
        monthly_savings: Monthly savings to try, in AED (e.g. [2500, 3000, 3500]).

    Returns:
        One ScenarioCell per pair, rates in the outer loop and savings in the inner
        loop, in the order given. ``reaches_goal_real`` is True when the real value
        is at least ``goal_real``.

    Raises:
        ValueError: on invalid inputs or an empty list of rates or savings.
    """
    if not annual_rates or not monthly_savings:
        raise ValueError("annual_rates and monthly_savings must each hold at least one value")
    _check_amount("goal_real", goal_real)
    cells: list[ScenarioCell] = []
    for rate in annual_rates:
        for monthly in monthly_savings:
            nominal = future_value(pv, monthly, rate, years)
            real = real_value(nominal, inflation, years)
            cells.append(
                ScenarioCell(
                    annual_rate=float(rate),
                    monthly_saving=float(monthly),
                    nominal_value=nominal,
                    real_value=real,
                    reaches_goal_real=real >= goal_real,
                )
            )
    return cells


def sensitivity(
    pv: float,
    monthly: float,
    annual_rate: float,
    inflation: float,
    years: int,
    rate_shift: float = 0.01,
    inflation_shift: float = 0.01,
    monthly_shift: float = 500.0,
    years_shift: int = 2,
) -> list[SensitivityRow]:
    """One-at-a-time sensitivity of the real value at the horizon (a tornado table).

    Each input is moved down and up by its shift while the others stay at the base
    case. Moves that would make an input invalid are clipped: the monthly saving
    stays at 0 or more and the horizon at 1 year or more.

    Args:
        pv: Savings invested today, in AED.
        monthly: Amount added at the end of every month, in AED.
        annual_rate: Expected return, annual decimal, compounded monthly.
        inflation: Annual inflation, decimal, compounded yearly.
        years: Horizon in whole years, at least 1.
        rate_shift: Move in the annual return, decimal (0.01 = 1 percentage point).
        inflation_shift: Move in annual inflation, decimal.
        monthly_shift: Move in the monthly saving, in AED a month.
        years_shift: Move in the horizon, in whole years.

    Returns:
        Four rows, in this order: "annual_rate", "inflation", "monthly_saving", "years".
        Values are real AED (today's money) at the (possibly shifted) horizon.

    Raises:
        ValueError: on invalid inputs or negative shifts.
    """
    _check_years(years)
    if years < 1:
        raise ValueError("years must be at least 1")
    for name, shift in (
        ("rate_shift", rate_shift),
        ("inflation_shift", inflation_shift),
        ("monthly_shift", monthly_shift),
    ):
        if not math.isfinite(shift) or shift < 0:
            raise ValueError(f"{name} must be finite and 0 or more (got {shift!r})")
    _check_years(years_shift)

    def real(p_monthly: float, p_rate: float, p_inflation: float, p_years: int) -> float:
        return real_value(future_value(pv, p_monthly, p_rate, p_years), p_inflation, p_years)

    base = real(monthly, annual_rate, inflation, years)
    low_monthly = max(0.0, monthly - monthly_shift)
    high_monthly = monthly + monthly_shift
    low_years = max(1, years - years_shift)
    high_years = years + years_shift
    low_rate, high_rate = annual_rate - rate_shift, annual_rate + rate_shift
    low_infl, high_infl = inflation - inflation_shift, inflation + inflation_shift

    def row(
        variable: str, base_input: float, low: float, high: float, lo_v: float, hi_v: float
    ) -> SensitivityRow:
        return SensitivityRow(
            variable=variable,
            base_input=float(base_input),
            low_input=float(low),
            high_input=float(high),
            base_real_value=base,
            low_real_value=lo_v,
            high_real_value=hi_v,
        )

    return [
        row(
            "annual_rate",
            annual_rate,
            low_rate,
            high_rate,
            real(monthly, low_rate, inflation, years),
            real(monthly, high_rate, inflation, years),
        ),
        row(
            "inflation",
            inflation,
            low_infl,
            high_infl,
            real(monthly, annual_rate, low_infl, years),
            real(monthly, annual_rate, high_infl, years),
        ),
        row(
            "monthly_saving",
            monthly,
            low_monthly,
            high_monthly,
            real(low_monthly, annual_rate, inflation, years),
            real(high_monthly, annual_rate, inflation, years),
        ),
        row(
            "years",
            years,
            low_years,
            high_years,
            real(monthly, annual_rate, inflation, low_years),
            real(monthly, annual_rate, inflation, high_years),
        ),
    ]
