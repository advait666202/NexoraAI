"""Monte Carlo goal simulation. Part C: Alex. Also used by POST /api/v1/plan/preview.

Conventions (docs/Nexora_AI_Tech_Stack.md, section 6.1):

- Money is in AED. Rates and volatility are annual decimals (0.08 = 8% a year,
  0.15 = 15% annualised volatility). Probabilities are decimals from 0 to 1.
- Monthly gross returns are lognormal:
  ``sigma_m = volatility / sqrt(12)``,
  ``mu_m = ln(1 + annual_rate / 12) - sigma_m ** 2 / 2``,
  ``G_t = exp(mu_m + sigma_m * Z_t)`` with ``Z_t ~ N(0, 1)``.
  Under this drift, ``E[G_t] = 1 + annual_rate / 12`` and at zero volatility
  every path matches ``nexora.engine.tvm.future_value`` exactly.
- Monthly savings are added at the **end** of every month after growth.
- Inflation compounds once a year: end-of-year nominal values at year ``y`` are
  deflated by ``(1 + inflation) ** y`` into today's money.
- Deterministic given ``seed`` (default 42) via ``numpy.random.default_rng``.
  No I/O and no LLM.

Base case (section 6.1), reproduced by tests/test_engine_monte_carlo.py:
AED 50,000 today, AED 2,500 a month, 8% a year, 3% inflation, 20 years,
15% volatility, goal AED 1,000,000, 10,000 paths, seed 42 gives P(real goal)
about 36% (0.3603) and P(nominal goal) about 82% (0.8183).
"""

from __future__ import annotations

import math
import numbers
from collections.abc import Sequence

import numpy as np

from nexora.schemas import MonteCarloResult, YearPercentiles

MONTHS_PER_YEAR = 12
MAX_YEARS = 50
DEFAULT_PATHS = 10_000
DEFAULT_SEED = 42
PERCENTILE_LEVELS = (10, 25, 50, 75, 90)


# --- validation helpers ------------------------------------------------------------


def _check_non_negative_finite(name: str, value: float, unit: str) -> None:
    if not math.isfinite(value) or value < 0:
        raise ValueError(f"{name} must be a finite {unit}, 0 or more (got {value!r})")


def _check_positive_finite(name: str, value: float, unit: str) -> None:
    if not math.isfinite(value) or value <= 0:
        raise ValueError(f"{name} must be a finite {unit} above 0 (got {value!r})")


def _check_annual_rate(name: str, value: float) -> None:
    if not math.isfinite(value) or value <= -1:
        raise ValueError(f"{name} must be a finite annual decimal above -1 (got {value!r})")


def _check_whole_int(name: str, value: int, *, minimum: int, maximum: int | None = None) -> int:
    if isinstance(value, bool) or not isinstance(value, numbers.Integral):
        raise ValueError(f"{name} must be a whole integer (got {value!r})")
    int_value = int(value)
    if int_value < minimum or (maximum is not None and int_value > maximum):
        bound = f"between {minimum} and {maximum}" if maximum is not None else f"{minimum} or more"
        raise ValueError(f"{name} must be {bound} (got {value!r})")
    return int_value


# --- simulation --------------------------------------------------------------------


def simulate(
    pv: float,
    monthly: float,
    annual_rate: float,
    inflation: float,
    years: int,
    volatility: float,
    goal: float,
    paths: int = DEFAULT_PATHS,
    seed: int = DEFAULT_SEED,
) -> MonteCarloResult:
    """Vectorised Monte Carlo simulation of monthly portfolio balances.

    Args:
        pv: Savings invested today, in AED.
        monthly: Amount added at the end of every month, in AED.
        annual_rate: Expected return, annual decimal (0.08 = 8% a year).
        inflation: Annual inflation, decimal (0.03 = 3% a year), compounded yearly.
        years: Investment horizon in whole years, 1 to 50.
        volatility: Annualised return volatility, decimal (0.15 = 15% a year).
        goal: Target amount in AED (tested against nominal final value and against
            real final value in today's money).
        paths: Number of simulated paths. Defaults to 10,000.
        seed: Non-negative integer seed for ``numpy.random.default_rng``. Defaults to 42.

    Returns:
        ``MonteCarloResult`` with ``p_goal_nominal``, ``p_goal_real``, ``mean_real``,
        ``median_real`` (at the horizon, in today's AED), and ``percentiles_by_year``
        for years ``0`` through ``years`` (10th, 25th, 50th, 75th and 90th percentiles
        in today's AED).

    Raises:
        ValueError: on invalid amounts, rates, horizon, volatility, path count or seed.
    """
    _check_non_negative_finite("volatility", volatility, "annual decimal")
    return simulate_with_volatility_path(
        pv=pv,
        monthly=monthly,
        annual_rate=annual_rate,
        inflation=inflation,
        years=years,
        volatility_path=[volatility],
        goal=goal,
        paths=paths,
        seed=seed,
    )


def simulate_with_volatility_path(
    pv: float,
    monthly: float,
    annual_rate: float,
    inflation: float,
    years: int,
    volatility_path: Sequence[float],
    goal: float,
    paths: int = DEFAULT_PATHS,
    seed: int = DEFAULT_SEED,
) -> MonteCarloResult:
    """``simulate`` with its own annualised volatility for each simulated month.

    Month ``k`` (1-based) uses ``volatility_path[k - 1]``; when the path is shorter than the
    horizon, its last value carries on. The drift is set month by month so that the expected
    gross return stays ``1 + annual_rate / 12`` whatever the volatility. The draws are the
    same as ``simulate`` (one ``(12, paths)`` block of standard normals per year, from the
    same seed), so a constant path reproduces ``simulate`` exactly. Used with the GARCH
    schedule from nexora.engine.garch.

    Raises:
        ValueError: on the same inputs as ``simulate``, or an empty or invalid path.
    """
    _check_non_negative_finite("pv", pv, "amount in AED")
    _check_non_negative_finite("monthly", monthly, "amount in AED")
    _check_annual_rate("annual_rate", annual_rate)
    _check_annual_rate("inflation", inflation)
    horizon_years = _check_whole_int("years", years, minimum=1, maximum=MAX_YEARS)
    if len(volatility_path) == 0:
        raise ValueError("volatility_path must have at least one value")
    for value in volatility_path:
        _check_non_negative_finite("volatility_path", value, "annual decimal")
    _check_positive_finite("goal", goal, "amount in AED")
    num_paths = _check_whole_int("paths", paths, minimum=1)
    rng_seed = _check_whole_int("seed", seed, minimum=0)

    months = horizon_years * MONTHS_PER_YEAR
    vols = np.array(
        [volatility_path[min(k, len(volatility_path) - 1)] for k in range(months)],
        dtype=np.float64,
    )
    sigma_by_month = vols / math.sqrt(MONTHS_PER_YEAR)
    mu_by_month = math.log(1.0 + annual_rate / MONTHS_PER_YEAR) - 0.5 * sigma_by_month**2
    no_risk = not np.any(sigma_by_month)

    rng = np.random.default_rng(rng_seed)
    balances = np.full(num_paths, float(pv), dtype=np.float64)

    pv_float = float(pv)
    percentiles_by_year: list[YearPercentiles] = [
        YearPercentiles(
            year=0,
            p10=pv_float,
            p25=pv_float,
            p50=pv_float,
            p75=pv_float,
            p90=pv_float,
        )
    ]

    inflation_factor = 1.0 + inflation
    real_balances = balances
    for year in range(1, horizon_years + 1):
        if no_risk:
            monthly_growth = 1.0 + annual_rate / MONTHS_PER_YEAR
            for _ in range(MONTHS_PER_YEAR):
                balances *= monthly_growth
                balances += monthly
        else:
            rows = slice((year - 1) * MONTHS_PER_YEAR, year * MONTHS_PER_YEAR)
            shocks = rng.standard_normal((MONTHS_PER_YEAR, num_paths))
            growth = np.exp(mu_by_month[rows, None] + sigma_by_month[rows, None] * shocks)
            for month in range(MONTHS_PER_YEAR):
                balances *= growth[month]
                balances += monthly

        real_balances = balances / (inflation_factor**year)
        p10, p25, p50, p75, p90 = np.percentile(real_balances, PERCENTILE_LEVELS)
        percentiles_by_year.append(
            YearPercentiles(
                year=year,
                p10=float(p10),
                p25=float(p25),
                p50=float(p50),
                p75=float(p75),
                p90=float(p90),
            )
        )

    p_goal_nominal = float(np.mean(balances >= goal))
    p_goal_real = float(np.mean(real_balances >= goal))
    mean_real = float(np.mean(real_balances))
    median_real = percentiles_by_year[-1].p50

    return MonteCarloResult(
        p_goal_nominal=p_goal_nominal,
        p_goal_real=p_goal_real,
        mean_real=mean_real,
        median_real=median_real,
        percentiles_by_year=percentiles_by_year,
    )
