"""The response of POST /api/v1/plan/preview: instant engine figures for a goal. Part A.

Every number here comes from the engine (nexora.engine.tvm and nexora.engine.monte_carlo),
never from an LLM. The preview runs no agents and fetches no market data.
"""

from pydantic import AwareDatetime, Field

from nexora.schemas.common import Evidence, NexoraModel, NonNegativeRate, Probability, Rate
from nexora.schemas.goal import Goal
from nexora.schemas.quant import MonteCarloResult


class PlanAssumptions(NexoraModel):
    """Planning assumptions the engine used for one preview. Supplied by Nexora, not the user."""

    annual_rate: Rate = Field(
        description="Expected return, annual decimal (0.08 = 8% a year), compounded monthly."
    )
    inflation: Rate = Field(
        description="Annual inflation, decimal (0.03 = 3% a year), compounded yearly."
    )
    volatility: NonNegativeRate = Field(
        description="Annual volatility the simulation used, decimal (0.15 = 15% a year)."
    )


class PlanPreview(NexoraModel):
    """Instant TVM and Monte Carlo figures for one goal. The body of the preview response."""

    goal: Goal = Field(
        description="The goal these figures were computed for, echoed back unchanged. "
        "The frontend compares it with the inputs on screen to tell whether figures are current."
    )
    assumptions: PlanAssumptions = Field(description="Assumptions the engine used.")
    future_value: float = Field(
        allow_inf_nan=False,
        description="Nominal value of the plan at the horizon, in AED (engine.future_value).",
    )
    real_value: float = Field(
        allow_inf_nan=False,
        description="future_value in today's money, in AED (engine.real_value).",
    )
    required_monthly_saving: float = Field(
        ge=0,
        allow_inf_nan=False,
        description="End-of-month saving that reaches the goal in today's money, in AED a month "
        "(engine.required_monthly_saving). 0 when current savings alone reach it.",
    )
    p_goal_real: Probability = Field(
        description="Share of simulated paths that reach the goal in today's money "
        "(engine.simulate, 10,000 paths, seed 42)."
    )
    p_goal_nominal: Probability = Field(
        description="Share of simulated paths that reach the goal amount before inflation."
    )
    monte_carlo: MonteCarloResult | None = Field(
        default=None,
        description="The full simulation behind p_goal_real and p_goal_nominal (engine.simulate, "
        "10,000 paths, seed 42): mean and median value at the horizon and the 10th to 90th "
        "percentiles for every year, in today's AED. None only from clients that predate it.",
    )
    computed_at: AwareDatetime = Field(description="When the engine computed these figures (UTC).")
    evidence: list[Evidence] = Field(
        default_factory=list,
        description="One record per figure, source_id 'preview:<field>', e.g. "
        "'preview:future_value'. url is None: the engine computed them, there is no external "
        "source. retrieved_at is computed_at.",
    )
