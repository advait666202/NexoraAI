"""Risk measures for the Quantitative Risk agent. Part C: Alex.

``measure_risk`` turns one series of daily returns and the plan's inputs into RiskMetrics:

- Historical: annualised volatility, the largest fall from a peak, and the daily CVaR at 95%.
- Volatility model: GARCH(1,1) with Student-t errors (nexora.engine.garch). Its forecast
  sets the volatility of the first simulated years, then the long-run level takes over. It
  falls back to constant historical volatility, with the reason, when the fit is not usable.
- Simulation: the seeded Monte Carlo with that volatility schedule gives the goal
  probabilities and percentiles. The constant-volatility simulation is kept as the baseline
  (``baseline``) whenever GARCH is used.
- One year ahead: value at risk and conditional value at risk at 95%, from the same seeded
  first-year draws as the simulation.

No I/O, no LLM. Every figure gets an engine evidence record (source_id 'risk:...').
"""

from __future__ import annotations

import math
from collections.abc import Sequence
from datetime import UTC, date, datetime

import numpy as np

from nexora.engine.garch import (
    DEFAULT_CONDITIONAL_YEARS,
    MIN_OBSERVATIONS,
    VolatilityFit,
    fit_garch,
)
from nexora.engine.monte_carlo import (
    DEFAULT_PATHS,
    DEFAULT_SEED,
    MONTHS_PER_YEAR,
    simulate,
    simulate_with_volatility_path,
)
from nexora.schemas import Evidence, RiskMetrics, VolatilityModelInfo

ENGINE_PUBLISHER = "Nexora AI"
HISTORY_SOURCE = "Nexora engine: historical risk measures"
SIMULATION_SOURCE = "Nexora engine: Monte Carlo simulation ({paths:,} paths, seed {seed})"
CONFIDENCE = 0.95


def max_drawdown(returns: Sequence[float]) -> float:
    """Largest fall from a peak of the value path the daily returns trace, as a positive decimal."""
    wealth = np.cumprod(1.0 + np.asarray(returns, dtype=np.float64))
    peaks = np.maximum.accumulate(np.concatenate(([1.0], wealth)))[1:]
    return float(max(0.0, np.max(1.0 - wealth / peaks)))


def daily_cvar(returns: Sequence[float], confidence: float = CONFIDENCE) -> float:
    """Average loss on the worst (1 - confidence) share of days, as a positive decimal."""
    values = np.asarray(returns, dtype=np.float64)
    cutoff = np.percentile(values, (1 - confidence) * 100)
    return float(max(0.0, -np.mean(values[values <= cutoff])))


def one_year_loss(
    annual_rate: float,
    volatility_path: Sequence[float],
    paths: int = DEFAULT_PATHS,
    seed: int = DEFAULT_SEED,
    confidence: float = CONFIDENCE,
) -> tuple[float, float]:
    """1-year value at risk and conditional value at risk of money invested today.

    Uses the first 12 monthly volatilities (the last value carries on) and the same first
    block of draws as ``simulate_with_volatility_path`` with this seed, so it describes the
    simulation's own first year. Returns (VaR, CVaR) as positive decimals of the amount.
    """
    if len(volatility_path) == 0:
        raise ValueError("volatility_path must have at least one value")
    vols = np.array(
        [volatility_path[min(k, len(volatility_path) - 1)] for k in range(MONTHS_PER_YEAR)],
        dtype=np.float64,
    )
    sigma = vols / math.sqrt(MONTHS_PER_YEAR)
    mu = math.log(1.0 + annual_rate / MONTHS_PER_YEAR) - 0.5 * sigma**2
    if not np.any(sigma):
        year_return = (1.0 + annual_rate / MONTHS_PER_YEAR) ** MONTHS_PER_YEAR - 1.0
        loss = max(0.0, -year_return)
        return loss, loss
    shocks = np.random.default_rng(seed).standard_normal((MONTHS_PER_YEAR, paths))
    year_returns = np.expm1((mu[:, None] + sigma[:, None] * shocks).sum(axis=0))
    cutoff = np.percentile(year_returns, (1 - confidence) * 100)
    var = max(0.0, -float(cutoff))
    cvar = max(0.0, -float(np.mean(year_returns[year_returns <= cutoff])))
    return var, cvar


def _evidence(source_id: str, claim: str, source: str, at: datetime, data_date: date | None):
    return Evidence(
        source_id=source_id,
        claim=claim,
        source_name=source,
        publisher=ENGINE_PUBLISHER,
        url=None,
        retrieved_at=at,
        data_date=data_date,
    )


def _pct(value: float) -> str:
    return f"{value:.1%}"


def _model_claim(fit: VolatilityFit, series: str | None, fit_end: date | None) -> str:
    where = f" of {series}" if series else ""
    until = f" up to {fit_end.isoformat()}" if fit_end else ""
    if fit.fallback:
        return (
            f"Constant volatility of {_pct(fit.long_run_volatility)} a year from "
            f"{fit.observations} daily returns{where}{until}. {fit.fallback_reason}"
        )
    return (
        f"{fit.model} fitted on {fit.observations} daily returns{where}{until}: next-day "
        f"volatility {_pct(fit.current_volatility)} a year, long-run "
        f"{_pct(fit.long_run_volatility)} a year, persistence {fit.persistence:.3f}; used for "
        f"the first {fit.conditional_years} simulated years, then the long-run level."
    )


def measure_risk(
    returns: Sequence[float],
    *,
    pv: float,
    monthly: float,
    annual_rate: float,
    inflation: float,
    years: int,
    goal: float,
    series: str | None = None,
    fit_end: date | None = None,
    conditional_years: int = DEFAULT_CONDITIONAL_YEARS,
    min_observations: int = MIN_OBSERVATIONS,
    paths: int = DEFAULT_PATHS,
    seed: int = DEFAULT_SEED,
    now: datetime | None = None,
) -> RiskMetrics:
    """Risk of the plan from one series of daily returns.

    Args:
        returns: Simple daily returns as decimals, oldest first (at least 2).
        pv, monthly, annual_rate, inflation, years, goal: The plan, as in
            ``monte_carlo.simulate``. Money in AED, rates as annual decimals.
        series: Symbol of the price series, for the evidence.
        fit_end: Trading date of the last return, for the evidence.
        conditional_years: Years (1 to 3) that follow the GARCH forecast.
        min_observations: Fewest returns the GARCH fit is tried on (default 500).
        paths, seed: Simulation size and seed (default 10,000 and 42).
        now: Computation time, for tests. Defaults to the current UTC time.

    Returns:
        RiskMetrics with the historical measures, the simulation, the 1-year VaR and CVaR,
        the volatility model and its evidence, and the constant-volatility baseline.
    """
    at = now or datetime.now(UTC)
    fit = fit_garch(returns, min_observations=min_observations, conditional_years=conditional_years)
    months = years * MONTHS_PER_YEAR
    schedule = fit.schedule(months)
    plan = dict(
        pv=pv, monthly=monthly, annual_rate=annual_rate, inflation=inflation, years=years, goal=goal
    )
    baseline = simulate(**plan, volatility=fit.sample_volatility, paths=paths, seed=seed)
    result = (
        baseline
        if fit.fallback
        else simulate_with_volatility_path(**plan, volatility_path=schedule, paths=paths, seed=seed)
    )
    var_1y, cvar_1y = one_year_loss(annual_rate, schedule, paths=paths, seed=seed)
    drawdown = max_drawdown(returns)
    cvar_daily = daily_cvar(returns)
    volatility_used = float(math.sqrt(np.mean(np.square(schedule))))

    simulation_source = SIMULATION_SOURCE.format(paths=paths, seed=seed)
    evidence = [
        _evidence(
            "risk:volatility_model",
            _model_claim(fit, series, fit_end),
            f"Nexora engine: {fit.model}",
            at,
            fit_end,
        ),
        _evidence(
            "risk:var_1y_95",
            f"1-year value at risk at 95%: {_pct(var_1y)} of the amount invested "
            "(5th percentile of the simulated first-year returns).",
            simulation_source,
            at,
            None,
        ),
        _evidence(
            "risk:cvar_1y_95",
            f"1-year conditional value at risk at 95%: {_pct(cvar_1y)} of the amount invested "
            "(average loss in the worst 5% of simulated first years).",
            simulation_source,
            at,
            None,
        ),
        _evidence(
            "risk:max_drawdown",
            f"Largest fall from a peak over the last {len(returns)} trading days"
            f"{f' of {series}' if series else ''}: {_pct(drawdown)}.",
            HISTORY_SOURCE,
            at,
            fit_end,
        ),
    ]
    if not fit.fallback:
        evidence.append(
            _evidence(
                "risk:baseline",
                f"Probability of reaching the goal in today's money: {_pct(result.p_goal_real)} "
                f"with the {fit.model} schedule, {_pct(baseline.p_goal_real)} with constant "
                f"historical volatility of {_pct(fit.sample_volatility)} a year (the baseline). "
                "Same paths and seed.",
                simulation_source,
                at,
                None,
            )
        )

    return RiskMetrics(
        annual_volatility=fit.sample_volatility,
        garch_volatility=None if fit.fallback else fit.current_volatility,
        volatility_used=volatility_used,
        max_drawdown=min(1.0, drawdown),
        cvar_95=cvar_daily,
        p_goal_nominal=result.p_goal_nominal,
        p_goal_real=result.p_goal_real,
        percentiles=result.percentiles_by_year,
        fallback_note=(
            f"{fit.fallback_reason} Historical volatility used." if fit.fallback else None
        ),
        var_1y_95=var_1y,
        cvar_1y_95=cvar_1y,
        volatility_model=VolatilityModelInfo(
            model=fit.model,
            fallback=fit.fallback,
            fallback_reason=fit.fallback_reason,
            series=series,
            observations=fit.observations,
            fit_end=fit_end,
            current_volatility=fit.current_volatility,
            long_run_volatility=fit.long_run_volatility,
            conditional_years=fit.conditional_years,
            persistence=fit.persistence,
            degrees_of_freedom=fit.degrees_of_freedom,
            evidence=evidence,
        ),
        baseline=None if fit.fallback else baseline,
    )
