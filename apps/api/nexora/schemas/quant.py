"""Outputs of the engine, the risk and portfolio agents and the critic (Part C, Alex).

Every number here comes from the engine (Python), never from an LLM.
"""

from datetime import date
from typing import Literal

from pydantic import Field, model_validator

from nexora.schemas.common import (
    AgentName,
    AmountAED,
    Evidence,
    NexoraModel,
    NonNegativeRate,
    Probability,
    Rate,
    Years,
)

WEIGHT_SUM_TOLERANCE = 1e-4


class YearPercentiles(NexoraModel):
    """Spread of simulated portfolio values at the end of one year, in AED, in today's money."""

    year: int = Field(ge=0, le=50, description="Years from today (0 = today).")
    p10: float = Field(allow_inf_nan=False, description="10th percentile value, in AED.")
    p25: float = Field(allow_inf_nan=False, description="25th percentile value, in AED.")
    p50: float = Field(allow_inf_nan=False, description="Median value, in AED.")
    p75: float = Field(allow_inf_nan=False, description="75th percentile value, in AED.")
    p90: float = Field(allow_inf_nan=False, description="90th percentile value, in AED.")


class MonteCarloResult(NexoraModel):
    """Result of engine.simulate(): 10,000 seeded paths of lognormal monthly returns."""

    p_goal_nominal: Probability = Field(
        description="Share of paths that reach the goal amount without adjusting for inflation."
    )
    p_goal_real: Probability = Field(
        description="Share of paths that reach the goal in today's money (after inflation)."
    )
    mean_real: float = Field(
        allow_inf_nan=False,
        description="Mean final value at the horizon, in AED, in today's money.",
    )
    median_real: float = Field(
        allow_inf_nan=False,
        description="Median final value at the horizon, in AED, in today's money.",
    )
    percentiles_by_year: list[YearPercentiles] = Field(
        default_factory=list,
        description="Value percentiles at the end of each year, in AED, in today's money.",
    )


class VolatilityModelInfo(NexoraModel):
    """How the risk agent modelled volatility, for the Assumptions chapter. Engine output."""

    model: str = Field(
        min_length=1,
        description="'GARCH(1,1) with Student-t errors', or 'Constant volatility (historical)' "
        "when the fallback was used.",
    )
    fallback: bool = Field(description="True when constant historical volatility was used.")
    fallback_reason: str | None = Field(
        default=None,
        description="Why the fallback was used, e.g. 'Only 320 daily returns; GARCH needs at "
        "least 500.' None when GARCH was used.",
    )
    series: str | None = Field(
        default=None, description="Symbol of the price series the model was fitted on."
    )
    observations: int = Field(ge=0, description="Daily returns the model was fitted on.")
    fit_end: date | None = Field(
        default=None,
        description="Trading date of the last return in the fit window. The window is the "
        "last `observations` trading days up to this date.",
    )
    current_volatility: NonNegativeRate = Field(
        description="Forecast volatility for the next trading day, annualised, as a decimal. "
        "Equal to long_run_volatility in the fallback.",
    )
    long_run_volatility: NonNegativeRate = Field(
        description="Unconditional (long-run) volatility, annualised, as a decimal.",
    )
    conditional_years: int = Field(
        ge=1,
        le=3,
        description="Simulated years that follow the model's forecast before the long-run "
        "volatility takes over.",
    )
    persistence: float | None = Field(
        default=None,
        allow_inf_nan=False,
        description="alpha + beta of the fitted GARCH: how slowly a shock fades. None in "
        "the fallback.",
    )
    degrees_of_freedom: float | None = Field(
        default=None,
        allow_inf_nan=False,
        description="Student-t degrees of freedom of the fitted errors. None in the fallback.",
    )
    evidence: list[Evidence] = Field(
        default_factory=list,
        description="Engine records for the model and the risk figures (source_id 'risk:...').",
    )


class RiskMetrics(NexoraModel):
    """Risk of the plan. Quantitative Risk agent."""

    annual_volatility: NonNegativeRate = Field(
        description="Historical volatility from daily returns, annualised, as a decimal "
        "(0.15 = 15% a year).",
    )
    garch_volatility: NonNegativeRate | None = Field(
        default=None,
        description="GARCH(1,1) forecast volatility, annualised, as a decimal. "
        "None when GARCH could not be fitted.",
    )
    volatility_used: NonNegativeRate = Field(
        description="The annual volatility the simulation used, as a decimal.",
    )
    max_drawdown: Probability = Field(
        description="Largest fall from a peak, as a positive decimal (0.35 = a 35% fall).",
    )
    cvar_95: NonNegativeRate = Field(
        description="Conditional value at risk at 95%: the average loss on the worst 5% of "
        "trading days, as a positive decimal (0.04 = 4%).",
    )
    p_goal_nominal: Probability = Field(
        description="Probability of reaching the goal amount without adjusting for inflation."
    )
    p_goal_real: Probability = Field(
        description="Probability of reaching the goal in today's money (after inflation)."
    )
    percentiles: list[YearPercentiles] = Field(
        default_factory=list,
        description="Value percentiles (10/25/50/75/90) at the end of each year, "
        "in AED, in today's money.",
    )
    fallback_note: str | None = Field(
        default=None,
        description="Set when a fallback was used, with the reason, e.g. "
        "'Price history too short for GARCH; historical volatility used.'",
    )
    var_1y_95: NonNegativeRate | None = Field(
        default=None,
        description="1-year value at risk at 95%: the loss on money invested for one year "
        "that 95% of simulated first years do not exceed, as a positive decimal (0.2 = 20%).",
    )
    cvar_1y_95: NonNegativeRate | None = Field(
        default=None,
        description="1-year conditional value at risk at 95%: the average loss in the worst 5% "
        "of simulated first years, as a positive decimal.",
    )
    volatility_model: VolatilityModelInfo | None = Field(
        default=None,
        description="The volatility model behind the simulation, with its evidence.",
    )
    baseline: MonteCarloResult | None = Field(
        default=None,
        description="The same simulation with constant (historical) volatility, kept as the "
        "baseline. None when the volatility model itself is the constant fallback.",
    )


class StrategyOption(NexoraModel):
    """One allocation, tested against the goal."""

    name: str = Field(min_length=1, description="Short name, e.g. 'Balanced, capped at 20%'.")
    weights: dict[str, float] = Field(
        description="Ticker symbol to portfolio weight, as decimals. Long-only: every weight "
        "is 0 to 1, and together they add up to 1.",
    )
    expected_return: Rate = Field(description="Expected annual return, as a decimal (0.08 = 8%).")
    volatility: NonNegativeRate = Field(description="Expected annual volatility, as a decimal.")
    p_goal_real: Probability = Field(
        description="Probability of reaching the goal in today's money with this allocation."
    )
    median_real_value: float = Field(
        allow_inf_nan=False,
        description="Median value at the horizon, in AED, in today's money.",
    )

    @model_validator(mode="after")
    def _weights_are_long_only_and_sum_to_one(self) -> "StrategyOption":
        if not self.weights:
            raise ValueError("weights must name at least one asset")
        if any(not 0 <= weight <= 1 for weight in self.weights.values()):
            raise ValueError("every weight must be between 0 and 1 (long-only)")
        if abs(sum(self.weights.values()) - 1) > WEIGHT_SUM_TOLERANCE:
            raise ValueError("weights must add up to 1")
        return self


class SavingOption(NexoraModel):
    """A change to the saving plan instead of the portfolio, e.g. save more or wait longer."""

    name: str = Field(min_length=1, description="Short name, e.g. 'Save AED 2,648 a month'.")
    monthly_saving: AmountAED = Field(description="Monthly saving this option needs, in AED.")
    years: Years = Field(description="Horizon this option needs, in whole years.")
    p_goal_real: Probability = Field(
        description="Probability of reaching the goal in today's money with this option."
    )


class StrategyCandidates(NexoraModel):
    """Allocation options and saving options for the person to choose from. Portfolio agent."""

    options: list[StrategyOption] = Field(
        default_factory=list, description="Allocations built under the constraints."
    )
    saving_options: list[SavingOption] = Field(
        default_factory=list, description="Ways to reach the goal by changing the saving plan."
    )
    benchmark: StrategyOption = Field(description="Equal-weight benchmark, for comparison.")
    fallback_note: str | None = Field(
        default=None,
        description="Set when a fallback was used, with the reason, e.g. "
        "'Optimiser failed; three fixed allocations used.'",
    )


class ValidationIssue(NexoraModel):
    """One problem the critic found."""

    type: Literal[
        "missing_evidence",
        "maths_mismatch",
        "stale_data",
        "constraint_breach",
        "critique",
        "other",
    ] = Field(description="Kind of problem. 'critique' is a point from the short LLM review.")
    detail: str = Field(min_length=1, description="What is wrong, in plain words.")
    agent_to_rerun: AgentName | None = Field(
        default=None, description="Agent that should run again to fix it, if any."
    )


class ValidationReport(NexoraModel):
    """Result of the checks on every claim and every figure. Validation & Critic agent."""

    passed: bool = Field(description="True if the plan can go to human review as it is.")
    issues: list[ValidationIssue] = Field(default_factory=list, description="Problems found.")
    revision_requested: bool = Field(
        default=False,
        description="True to ask for the one allowed revision before human review.",
    )
