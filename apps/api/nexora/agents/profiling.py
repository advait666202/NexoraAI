"""Investor Profiling agent: validates the goal and returns InvestorProfile. Part A: Advait.

Signature from docs/Nexora_AI_Tech_Stack.md, section 6.1. The goal is already validated by
the Goal schema at the route, so this agent records the risk band, the volatility the plan
starts from, and which optional inputs were left out (their default of 0 was used). No LLM.
"""

from __future__ import annotations

from nexora.plan import planning_assumptions
from nexora.schemas import InvestorProfile, RunState

# Goal fields with a default: when the investor leaves one out, the default is used and noted.
OPTIONAL_FIELDS = ("current_savings", "monthly_saving")


def run_profiling(state: RunState) -> InvestorProfile:
    """The validated goal, its risk band and the starting volatility assumption."""
    goal = state.goal
    return InvestorProfile(
        goal=goal,
        risk_band=goal.risk_comfort,
        # The platform's planning volatility, the same one the preview uses, until risk bands
        # carry their own assumptions (nexora/plan.py).
        volatility_assumption=planning_assumptions(goal).volatility,
        missing_fields=[name for name in OPTIONAL_FIELDS if name not in goal.model_fields_set],
    )
