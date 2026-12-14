"""Portfolio Strategy agent: allocation options tested against the goal.

Moved from Part C (Alex) to Zedan by Advait. Signature from docs/Nexora_AI_Tech_Stack.md,
section 6.1.

The plan's fallback (section 8.1 and section 10): the run has only one price series, the
market agent's synthetic ``SYNTHETIC-SERIES``, so an optimiser would have nothing to choose
between. Instead of CVXPY the agent tests three fixed long-only mixes of that series and cash:

- cautious: 30% series, 70% cash
- balanced: 60% series, 40% cash
- bold: 90% series, 10% cash

plus an equal-weight benchmark (50% series, 50% cash) and saving options. ``fallback_note``
says why the allocations are fixed.

Where the numbers come from:

- The series is assumed to return the plan's ``annual_rate`` (nexora.plan, the same
  assumption the preview and the risk agent use) with the risk agent's ``volatility_used``
  (GARCH on the series). Without risk metrics, the profile's volatility assumption is used,
  then the plan's.
- Cash earns nothing and does not move, so a mix with weight ``w`` in the series has an
  expected return of ``w * annual_rate`` and a volatility of ``w * volatility``. The mix is
  taken as rebalanced every month.
- The probability of the goal and the median value come from ``nexora.engine.monte_carlo.
  simulate`` (10,000 paths, seed 42); the saving options from ``nexora.engine.tvm``.

Exclusions: a holding whose symbol is in ``goal.exclusions`` (any case) is never held. If the
series is excluded, the only option is cash; if cash is excluded, the only option is the
series. Excluding both fails the run with a message that says so.

No language model is used.
"""

from __future__ import annotations

from dataclasses import dataclass

from nexora.engine.monte_carlo import MAX_YEARS, simulate
from nexora.engine.tvm import required_monthly_saving
from nexora.plan import planning_assumptions
from nexora.schemas import (
    Goal,
    PriceSeries,
    RunState,
    SavingOption,
    StrategyCandidates,
    StrategyOption,
)

CASH = "CASH"

# Share of the series in each fixed allocation; the rest is cash.
FIXED_MIXES: tuple[tuple[str, float], ...] = (
    ("cautious", 0.30),
    ("balanced", 0.60),
    ("bold", 0.90),
)
BENCHMARK_SERIES_WEIGHT = 0.5  # equal weight across the two holdings: the series and cash


@dataclass(frozen=True)
class _Inputs:
    """What every option is simulated with."""

    goal: Goal
    symbol: str | None  # None when the series is excluded or there is no series
    series_return: float
    series_volatility: float
    inflation: float


def _excluded(symbol: str, goal: Goal) -> bool:
    return symbol.casefold() in {item.strip().casefold() for item in goal.exclusions}


def _series(state: RunState) -> PriceSeries | None:
    """The longest price series with history that the person has not excluded."""
    research = state.market_research
    candidates = [*research.benchmarks, *research.assets] if research else []
    usable = [
        series
        for series in candidates
        if len(series.daily_returns) >= 2 and not _excluded(series.symbol, state.goal)
    ]
    if not usable:
        return None
    return max(usable, key=lambda series: len(series.daily_returns))


def _series_volatility(state: RunState, default: float) -> float:
    if state.risk_metrics is not None:
        return state.risk_metrics.volatility_used
    if state.investor_profile is not None:
        return state.investor_profile.volatility_assumption
    return default


def _percent(weight: float) -> str:
    return f"{weight:.0%}"


def _weights(symbol: str | None, series_weight: float) -> dict[str, float]:
    if symbol is None:
        return {CASH: 1.0}
    weights = {symbol: series_weight, CASH: round(1.0 - series_weight, 10)}
    return {name: weight for name, weight in weights.items() if weight > 0}


def _option(inputs: _Inputs, name: str, series_weight: float) -> StrategyOption:
    """One allocation and its engine figures."""
    if inputs.symbol is None:
        series_weight = 0.0
    expected_return = series_weight * inputs.series_return
    volatility = series_weight * inputs.series_volatility
    goal = inputs.goal
    result = simulate(
        goal.current_savings,
        goal.monthly_saving,
        expected_return,
        inputs.inflation,
        goal.years,
        volatility,
        goal.target_amount,
    )
    return StrategyOption(
        name=name,
        weights=_weights(inputs.symbol, series_weight),
        expected_return=expected_return,
        volatility=volatility,
        p_goal_real=result.p_goal_real,
        median_real_value=result.median_real,
    )


def _label(inputs: _Inputs, series_weight: float) -> str:
    if inputs.symbol is None:
        return "100% cash"
    if series_weight >= 1:
        return f"100% {inputs.symbol}"
    return f"{_percent(series_weight)} {inputs.symbol}, {_percent(1 - series_weight)} cash"


def _saving_options(inputs: _Inputs, reference: StrategyOption) -> list[SavingOption]:
    """Save more, or keep saving for longer, both with the reference allocation's return."""
    goal = inputs.goal
    rate, volatility = reference.expected_return, reference.volatility
    options: list[SavingOption] = []

    needed = required_monthly_saving(
        goal.target_amount, goal.current_savings, rate, inputs.inflation, goal.years
    )
    with_needed = simulate(
        goal.current_savings,
        needed,
        rate,
        inputs.inflation,
        goal.years,
        volatility,
        goal.target_amount,
    )
    options.append(
        SavingOption(
            name=f"Save AED {needed:,.0f} a month for {goal.years} years ({reference.name})",
            monthly_saving=needed,
            years=goal.years,
            p_goal_real=with_needed.p_goal_real,
        )
    )

    if needed > goal.monthly_saving:
        for years in range(goal.years + 1, MAX_YEARS + 1):
            enough = required_monthly_saving(
                goal.target_amount, goal.current_savings, rate, inputs.inflation, years
            )
            if enough <= goal.monthly_saving:
                longer = simulate(
                    goal.current_savings,
                    goal.monthly_saving,
                    rate,
                    inputs.inflation,
                    years,
                    volatility,
                    goal.target_amount,
                )
                options.append(
                    SavingOption(
                        name=f"Keep AED {goal.monthly_saving:,.0f} a month for {years} years "
                        f"({reference.name})",
                        monthly_saving=goal.monthly_saving,
                        years=years,
                        p_goal_real=longer.p_goal_real,
                    )
                )
                break
    return options


def _fallback_note(inputs: _Inputs, cash_allowed: bool) -> str:
    rate = f"{inputs.series_return:.1%}"
    volatility = f"{inputs.series_volatility:.1%}"
    if inputs.symbol is None:
        return (
            "The price series is excluded, so the only allocation is cash, assumed to earn 0% "
            "a year. No optimiser is used: there is nothing else to hold."
        )
    if not cash_allowed:
        return (
            f"Cash is excluded, so the only allocation is 100% {inputs.symbol}. No optimiser is "
            f"used: there is only one price series. It is assumed to return {rate} a year "
            f"(the plan's assumption) with {volatility} volatility."
        )
    return (
        f"Fixed allocations: the run has only one price series, {inputs.symbol} (synthetic data, "
        "not market data), so an optimiser would have nothing to choose between. Three fixed "
        "long-only mixes of the series and cash are tested instead (30%, 60% and 90% in the "
        f"series). The series is assumed to return {rate} a year (the plan's assumption) with "
        f"{volatility} volatility; cash is assumed to earn 0% and not to move. The benchmark "
        "is an equal 50/50 mix."
    )


def run_portfolio(state: RunState) -> StrategyCandidates:
    """Three fixed allocations, an equal-weight benchmark and saving options for the goal.

    Raises:
        ValueError: when the goal excludes both the price series and cash.
    """
    goal = state.goal
    assumptions = planning_assumptions(goal)
    series = _series(state)
    cash_allowed = not _excluded(CASH, goal)
    if series is None and not cash_allowed:
        raise ValueError(
            "the goal excludes both the price series and cash, so there is nothing to hold."
        )
    inputs = _Inputs(
        goal=goal,
        symbol=series.symbol if series else None,
        series_return=assumptions.annual_rate,
        series_volatility=_series_volatility(state, assumptions.volatility),
        inflation=assumptions.inflation,
    )

    if inputs.symbol is None or not cash_allowed:
        series_weight = 0.0 if inputs.symbol is None else 1.0
        only = _option(inputs, f"Only option: {_label(inputs, series_weight)}", series_weight)
        options = [only]
        benchmark = only
        reference = only
    else:
        options = [
            _option(inputs, f"{risk.capitalize()}: {_label(inputs, weight)}", weight)
            for risk, weight in FIXED_MIXES
        ]
        benchmark = _option(
            inputs,
            f"Equal weight: {_label(inputs, BENCHMARK_SERIES_WEIGHT)}",
            BENCHMARK_SERIES_WEIGHT,
        )
        by_risk = dict(zip((risk for risk, _ in FIXED_MIXES), options, strict=True))
        reference = by_risk.get(goal.risk_comfort, by_risk["balanced"])

    return StrategyCandidates(
        options=options,
        saving_options=_saving_options(inputs, reference),
        benchmark=benchmark,
        fallback_note=_fallback_note(inputs, cash_allowed),
    )
