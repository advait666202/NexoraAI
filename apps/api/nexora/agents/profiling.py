"""Investor Profiling agent: validates the goal and returns InvestorProfile. Part A: Advait.

Deterministic, no data and no language model. It records:

- the goal as validated (Pydantic has already checked every range);
- the risk band: the person's own risk comfort, lowered (never raised) when the horizon is
  too short to sit out a fall in prices;
- the volatility the rest of the run starts from: the planning assumption, the same one
  POST /api/v1/plan/preview uses, so the run and the preview agree;
- the goal fields the person left out, for which the default (0 or an empty list) was used.

The orchestrator passes the goal with the fields the person actually sent (see
orchestrator/graph.py, ``goal_fields``), so ``missing_fields`` survives the checkpointer.
"""

from __future__ import annotations

from nexora.plan import planning_assumptions
from nexora.schemas import Goal, InvestorProfile, RiskLevel, RunState

# Horizons too short for a bold or balanced band: a fall in prices may not recover in time.
CAUTIOUS_UP_TO_YEARS = 3
BALANCED_UP_TO_YEARS = 5

# Goal fields that have a default and so can be left out.
OPTIONAL_FIELDS = ("current_savings", "monthly_saving", "exclusions")

_ORDER: tuple[RiskLevel, ...] = ("cautious", "balanced", "bold")


def risk_band(comfort: RiskLevel, years: int) -> RiskLevel:
    """The person's risk comfort, capped by the horizon. Never higher than the comfort."""
    if years <= CAUTIOUS_UP_TO_YEARS:
        cap: RiskLevel = "cautious"
    elif years <= BALANCED_UP_TO_YEARS:
        cap = "balanced"
    else:
        cap = "bold"
    return min(comfort, cap, key=_ORDER.index)


def missing_fields(goal: Goal) -> list[str]:
    """Optional goal fields the person did not send, in schema order."""
    return [name for name in OPTIONAL_FIELDS if name not in goal.model_fields_set]


def run_profiling(state: RunState) -> InvestorProfile:
    goal = state.goal
    return InvestorProfile(
        goal=goal,
        risk_band=risk_band(goal.risk_comfort, goal.years),
        volatility_assumption=planning_assumptions(goal).volatility,
        missing_fields=missing_fields(goal),
    )
