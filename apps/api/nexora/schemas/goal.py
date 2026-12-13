"""The investor's goal (from the frontend) and the validated profile (from the profiling agent)."""

from pydantic import Field

from nexora.schemas.common import (
    AmountAED,
    Currency,
    GoalType,
    NexoraModel,
    NonNegativeRate,
    RiskLevel,
    Years,
)


class Goal(NexoraModel):
    """What the investor wants. The body of POST /api/v1/runs and /api/v1/plan/preview."""

    goal_type: GoalType = Field(
        description="What the money is for: retirement, education, investments, "
        "business_expansion, emergency_fund or equipment_purchase. It frames the wording on "
        "screen and the agents' context; the engine's figures do not depend on it.",
    )
    target_amount: float = Field(
        gt=0,
        allow_inf_nan=False,
        description="Goal amount in AED, in today's money, e.g. 1000000. "
        "The engine tests it in nominal and in real (after inflation) terms.",
    )
    years: Years = Field(description="Investment horizon in whole years, 1 to 50.")
    current_savings: AmountAED = Field(
        default=0,
        description="Savings invested today, in AED. Defaults to 0 if left out.",
    )
    monthly_saving: AmountAED = Field(
        default=0,
        description="Amount added at the end of every month, in AED. Defaults to 0 if left out.",
    )
    risk_comfort: RiskLevel = Field(
        description="How much ups and downs the investor accepts: cautious, balanced or bold.",
    )
    exclusions: list[str] = Field(
        default_factory=list,
        description="Ticker symbols or sectors the investor does not want to hold, "
        "e.g. ['tobacco', 'ADNOCDIST'].",
    )


class InvestorProfile(NexoraModel):
    """The validated goal plus the assumptions the rest of the run starts from. Profiling agent."""

    goal: Goal = Field(description="The goal as validated.")
    risk_band: RiskLevel = Field(
        description="Risk band used for the plan, set from risk_comfort and the horizon.",
    )
    volatility_assumption: NonNegativeRate = Field(
        description="Annual volatility assumed for this risk band before market data is in, "
        "as a decimal (0.15 = 15% a year).",
    )
    currency: Currency = Field(default="AED", description="Currency of every amount: always AED.")
    missing_fields: list[str] = Field(
        default_factory=list,
        description="Goal fields the investor left out, for which the default was used, "
        "e.g. ['monthly_saving'].",
    )
