"""Investment timing comparison: invest now, phase in, wait, or keep a cash reserve first.

Part C (engine). Written for the assistant (POST /api/v1/assistant/messages); Alex owns
this lane, so this module needs his review.

Every option runs on the **same** simulated market paths as ``monte_carlo.simulate`` (same
model, same seed, same draw order), so the differences between options come from timing
alone, not from simulation noise. "Invest now" reproduces ``simulate`` exactly.

Conventions (docs/Nexora_AI_Tech_Stack.md, section 6.1, as in monte_carlo.py):

- Money in AED; rates and volatility are annual decimals; probabilities 0 to 1.
- Monthly lognormal gross returns with drift ``ln(1 + annual_rate / 12) - sigma_m ** 2 / 2``.
- Monthly savings are added at the end of each month, after that month's growth.
- Cash that is not invested earns **0%** (a stated assumption of the comparison, not a
  forecast of deposit rates). Inflation still erodes it.
- The window (default 12 months) is a scenario parameter for the comparison, not advice.

The options:

- ``invest_now``: current savings invested today; every monthly saving invested.
- ``phase_in``: current savings held in cash and moved into the market in equal parts at the
  end of each of the first ``window`` months; every monthly saving invested.
- ``wait``: nothing invested for ``window`` months. Current savings and the monthly savings
  of that period stay in cash, then all of it is invested at the end of the window.
- ``reserve_first``: current savings invested today; the monthly savings of the first
  ``window`` months stay in cash for the whole horizon as a reserve; later savings invested.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Literal

import numpy as np

from nexora.engine.monte_carlo import (
    DEFAULT_PATHS,
    DEFAULT_SEED,
    MAX_YEARS,
    MONTHS_PER_YEAR,
    _check_annual_rate,
    _check_non_negative_finite,
    _check_positive_finite,
    _check_whole_int,
)

TimingKey = Literal["invest_now", "phase_in", "wait", "reserve_first"]
TIMING_KEYS: tuple[TimingKey, ...] = ("invest_now", "phase_in", "wait", "reserve_first")
DEFAULT_WINDOW_MONTHS = 12


@dataclass(frozen=True)
class TimingOption:
    """One timing option's outcome.

    ``p_goal_real``, ``median_real`` and ``p10_real`` are at the horizon, in today's money
    (AED). ``p10_at_window_end`` is the 10th percentile of the total (market plus cash) at the
    end of the window, in AED as they will be then: the short-term downside each option has.
    """

    key: TimingKey
    p_goal_real: float
    median_real: float
    p10_real: float
    p10_at_window_end: float
    window_months: int


def simulate_timing(
    pv: float,
    monthly: float,
    annual_rate: float,
    inflation: float,
    years: int,
    volatility: float,
    goal: float,
    window_months: int = DEFAULT_WINDOW_MONTHS,
    paths: int = DEFAULT_PATHS,
    seed: int = DEFAULT_SEED,
) -> dict[TimingKey, TimingOption]:
    """Compare the four timing options on the same seeded market paths.

    Args:
        pv: Savings available today, in AED.
        monthly: Amount saved at the end of every month, in AED.
        annual_rate: Expected return, annual decimal.
        inflation: Annual inflation, decimal, compounded yearly.
        years: Horizon in whole years, 1 to 50.
        volatility: Annualised volatility, decimal.
        goal: Goal in AED, in today's money.
        window_months: Months of phasing in, waiting or reserving; capped at the horizon.
        paths: Simulated paths. Defaults to 10,000.
        seed: Seed for ``numpy.random.default_rng``. Defaults to 42.

    Returns:
        One TimingOption per key, in TIMING_KEYS order. ``p_goal_real`` is the share of paths
        whose total (market plus cash) in today's money is at least ``goal``;
        ``p10_at_window_end`` is the 10th percentile of that total at the end of the window,
        before any inflation adjustment.

    Raises:
        ValueError: on invalid inputs, as ``monte_carlo.simulate``.
    """
    _check_non_negative_finite("pv", pv, "amount in AED")
    _check_non_negative_finite("monthly", monthly, "amount in AED")
    _check_annual_rate("annual_rate", annual_rate)
    _check_annual_rate("inflation", inflation)
    horizon_years = _check_whole_int("years", years, minimum=1, maximum=MAX_YEARS)
    _check_non_negative_finite("volatility", volatility, "annual decimal")
    _check_positive_finite("goal", goal, "amount in AED")
    window = _check_whole_int("window_months", window_months, minimum=1)
    num_paths = _check_whole_int("paths", paths, minimum=1)
    rng_seed = _check_whole_int("seed", seed, minimum=0)

    months = horizon_years * MONTHS_PER_YEAR
    window = min(window, months)
    sigma_m = volatility / math.sqrt(MONTHS_PER_YEAR)
    mu_m = math.log(1.0 + annual_rate / MONTHS_PER_YEAR) - 0.5 * sigma_m * sigma_m
    rng = np.random.default_rng(rng_seed)

    def zeros() -> np.ndarray:
        return np.zeros(num_paths, dtype=np.float64)

    market = {key: zeros() for key in TIMING_KEYS}
    cash = {key: zeros() for key in TIMING_KEYS}
    market["invest_now"] += pv
    market["reserve_first"] += pv
    cash["phase_in"] += pv
    cash["wait"] += pv
    tranche = pv / window

    at_window_end: dict[TimingKey, float] = {}
    month = 0
    for _ in range(horizon_years):
        if sigma_m == 0.0:
            growth_rows = [np.full(num_paths, 1.0 + annual_rate / MONTHS_PER_YEAR)] * 12
        else:
            shocks = rng.standard_normal((MONTHS_PER_YEAR, num_paths))
            growth = np.exp(mu_m + sigma_m * shocks)
            growth_rows = [growth[row] for row in range(MONTHS_PER_YEAR)]
        for growth_row in growth_rows:
            month += 1
            in_window = month <= window
            for key in TIMING_KEYS:
                market[key] *= growth_row

            market["invest_now"] += monthly

            market["phase_in"] += monthly
            if in_window:
                market["phase_in"] += tranche
                cash["phase_in"] -= tranche

            if in_window:
                cash["wait"] += monthly
                if month == window:
                    market["wait"] += cash["wait"]
                    cash["wait"][:] = 0.0
            else:
                market["wait"] += monthly

            if in_window:
                cash["reserve_first"] += monthly
            else:
                market["reserve_first"] += monthly

            if month == window:
                for key in TIMING_KEYS:
                    total = market[key] + np.maximum(cash[key], 0.0)
                    at_window_end[key] = float(np.percentile(total, 10))

    deflator = (1.0 + inflation) ** horizon_years
    results: dict[TimingKey, TimingOption] = {}
    for key in TIMING_KEYS:
        real = (market[key] + np.maximum(cash[key], 0.0)) / deflator
        p10, p50 = np.percentile(real, (10, 50))
        results[key] = TimingOption(
            key=key,
            p_goal_real=float(np.mean(real >= goal)),
            median_real=float(p50),
            p10_real=float(p10),
            p10_at_window_end=at_window_end[key],
            window_months=window,
        )
    return results
