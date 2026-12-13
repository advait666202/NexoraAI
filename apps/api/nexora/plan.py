"""Instant plan preview for POST /api/v1/plan/preview. Part A (route), Part C (engine).

Every figure comes from nexora.engine (TVM and the seeded Monte Carlo simulation). No agent,
no LLM and no market data are involved, so the answer is instant and repeatable: the same
goal always gives the same figures.

The planning assumptions are the platform defaults from docs/Nexora_AI_Tech_Stack.md,
section 6.1 (8% return, 3% inflation, 15% volatility). They are the same for every risk
comfort until the profiling agent maps risk bands to assumptions; the response always says
which assumptions were used, so the screen never has to guess.
"""

from __future__ import annotations

from datetime import UTC, datetime

from nexora.engine.monte_carlo import DEFAULT_PATHS, DEFAULT_SEED, simulate
from nexora.engine.tvm import future_value, real_value, required_monthly_saving
from nexora.schemas import Evidence, Goal, PlanAssumptions, PlanPreview

DEFAULT_ASSUMPTIONS = PlanAssumptions(annual_rate=0.08, inflation=0.03, volatility=0.15)

ENGINE_PUBLISHER = "Nexora AI"
TVM_SOURCE = "Nexora engine: time value of money"
MC_SOURCE = f"Nexora engine: Monte Carlo simulation ({DEFAULT_PATHS:,} paths, seed {DEFAULT_SEED})"


def planning_assumptions(goal: Goal) -> PlanAssumptions:
    """The assumptions the preview uses for this goal: the platform defaults for now."""
    del goal  # Same defaults for every goal until risk bands carry their own assumptions.
    return DEFAULT_ASSUMPTIONS.model_copy()


def simulation_inputs(goal: Goal, volatility: float | None = None) -> dict[str, float | int]:
    """Keyword arguments for engine.simulate for this goal and the planning assumptions.

    ``volatility`` replaces the assumption's volatility when given (e.g. the investor
    profile's). The preview, the run's own simulation and the critic's re-check all use this,
    so they always simulate the same plan.
    """
    assumptions = planning_assumptions(goal)
    return {
        "pv": goal.current_savings,
        "monthly": goal.monthly_saving,
        "annual_rate": assumptions.annual_rate,
        "inflation": assumptions.inflation,
        "years": goal.years,
        "volatility": assumptions.volatility if volatility is None else volatility,
        "goal": goal.target_amount,
    }


def _aed(value: float) -> str:
    return f"AED {value:,.0f}"


def _engine_evidence(field: str, claim: str, source_name: str, at: datetime) -> Evidence:
    return Evidence(
        source_id=f"preview:{field}",
        claim=claim,
        source_name=source_name,
        publisher=ENGINE_PUBLISHER,
        url=None,
        retrieved_at=at,
    )


def preview_plan(goal: Goal, *, now: datetime | None = None) -> PlanPreview:
    """Engine figures for ``goal`` with the platform's planning assumptions.

    Args:
        goal: The validated goal from the request body.
        now: Computation time, for tests. Defaults to the current UTC time.

    Returns:
        A PlanPreview that echoes ``goal`` unchanged, names the assumptions, and carries one
        engine evidence record per figure.
    """
    at = now or datetime.now(UTC)
    assumptions = planning_assumptions(goal)
    rate, inflation = assumptions.annual_rate, assumptions.inflation

    nominal = future_value(goal.current_savings, goal.monthly_saving, rate, goal.years)
    real = real_value(nominal, inflation, goal.years)
    required = required_monthly_saving(
        goal.target_amount, goal.current_savings, rate, inflation, goal.years
    )
    simulation = simulate(**simulation_inputs(goal))

    years = f"{goal.years} year{'s' if goal.years != 1 else ''}"
    evidence = [
        _engine_evidence(
            "future_value",
            f"Nominal value after {years}: {_aed(nominal)}",
            TVM_SOURCE,
            at,
        ),
        _engine_evidence(
            "real_value",
            f"Value after {years} in today's money: {_aed(real)}",
            TVM_SOURCE,
            at,
        ),
        _engine_evidence(
            "required_monthly_saving",
            f"Monthly saving that reaches {_aed(goal.target_amount)} in today's money: "
            f"{_aed(required)}",
            TVM_SOURCE,
            at,
        ),
        _engine_evidence(
            "p_goal_real",
            f"Share of simulated paths reaching {_aed(goal.target_amount)} in today's money: "
            f"{simulation.p_goal_real:.1%}",
            MC_SOURCE,
            at,
        ),
        _engine_evidence(
            "p_goal_nominal",
            f"Share of simulated paths reaching {_aed(goal.target_amount)} before inflation: "
            f"{simulation.p_goal_nominal:.1%}",
            MC_SOURCE,
            at,
        ),
    ]

    return PlanPreview(
        goal=goal,
        assumptions=assumptions,
        future_value=nominal,
        real_value=real,
        required_monthly_saving=required,
        p_goal_real=simulation.p_goal_real,
        p_goal_nominal=simulation.p_goal_nominal,
        computed_at=at,
        evidence=evidence,
    )
