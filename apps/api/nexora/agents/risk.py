"""Quantitative Risk agent: volatility, drawdown, CVaR, goal probability. Part C: Alex.

Signature from docs/Nexora_AI_Tech_Stack.md, section 6.1. A thin wrapper: it picks the
price series and the plan's inputs from RunState, and nexora.engine.risk computes every
figure (GARCH(1,1) with Student-t errors, the seeded Monte Carlo with its
constant-volatility baseline, 1-year VaR and CVaR, drawdown). No LLM.
"""

from __future__ import annotations

from typing import TYPE_CHECKING

from nexora.engine.risk import measure_risk
from nexora.plan import planning_assumptions

if TYPE_CHECKING:
    from nexora.schemas import PriceSeries, RiskMetrics, RunState


def _longest_series(state: RunState) -> PriceSeries:
    """The series with the most daily returns. Benchmarks win ties, as broad market indices."""
    research = state.market_research
    candidates = [*research.benchmarks, *research.assets] if research else []
    with_history = [series for series in candidates if len(series.daily_returns) >= 2]
    if not with_history:
        raise ValueError("No price history in market_research: the risk agent needs daily returns.")
    return max(with_history, key=lambda series: len(series.daily_returns))


def run_risk(state: RunState) -> RiskMetrics:
    """Risk of the plan in ``state.goal``, from the longest price series in the run.

    Raises:
        ValueError: When market_research has no series with at least two daily returns.
    """
    series = _longest_series(state)
    goal = state.goal
    assumptions = planning_assumptions(goal)
    return measure_risk(
        series.daily_returns,
        pv=goal.current_savings,
        monthly=goal.monthly_saving,
        annual_rate=assumptions.annual_rate,
        inflation=assumptions.inflation,
        years=goal.years,
        goal=goal.target_amount,
        series=series.symbol,
        fit_end=series.data_date,
    )
