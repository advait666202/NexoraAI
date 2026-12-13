"""Shared building blocks: the base model, common value types and the one Evidence model.

Units used everywhere:
- Money is in AED (UAE dirham), as a plain number: 2500 means AED 2,500.
- Rates, returns, volatilities and weights are decimals: 0.08 means 8%.
- Probabilities are between 0 and 1: 0.36 means 36%.
- Years are whole years unless stated.
- Timestamps carry a time zone and are stored in UTC.
"""

from datetime import date
from typing import Annotated, Literal

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field


class NexoraModel(BaseModel):
    """Base for every Nexora schema. Unknown fields are rejected, so a typo fails loudly."""

    model_config = ConfigDict(extra="forbid")


Currency = Literal["AED"]
RiskLevel = Literal["cautious", "balanced", "bold"]
GoalType = Literal[
    "retirement",
    "education",
    "investments",
    "business_expansion",
    "emergency_fund",
    "equipment_purchase",
]
AgentName = Literal["profiling", "market", "fundamental", "news", "risk", "portfolio", "critic"]

# Reusable number types. Each field adds its own description with the exact meaning.
AmountAED = Annotated[float, Field(ge=0, allow_inf_nan=False)]
Rate = Annotated[float, Field(allow_inf_nan=False)]
NonNegativeRate = Annotated[float, Field(ge=0, allow_inf_nan=False)]
Probability = Annotated[float, Field(ge=0, le=1, allow_inf_nan=False)]
Years = Annotated[int, Field(ge=1, le=50)]


class Evidence(NexoraModel):
    """One sourced fact. Every agent attaches these, and the critic checks claims against them."""

    source_id: str = Field(
        min_length=1,
        description="Unique id of this evidence record. Other outputs and the critic "
        "cite it by this id.",
    )
    claim: str = Field(
        min_length=1,
        description="The fact this record supports, in plain words, "
        "e.g. 'ADNOCDIST closed at AED 4.12 on 2026-12-11'.",
    )
    source_name: str = Field(
        min_length=1,
        description="Title of the dataset or source, e.g. 'Real-time market data'.",
    )
    publisher: str = Field(
        min_length=1,
        description="Who publishes the data, e.g. 'Abu Dhabi Securities Exchange (ADX)'.",
    )
    resource_id: str | None = Field(
        default=None,
        description="Bayanat resource GUID when the data came from Bayanat; "
        "None for other sources.",
    )
    url: str | None = Field(
        default=None,
        description="Link to the dataset or page the fact came from. "
        "None only for figures the Nexora engine computed itself.",
    )
    retrieved_at: AwareDatetime = Field(
        description="When the data was fetched, with time zone (UTC).",
    )
    data_date: date | None = Field(
        default=None,
        description="The date the data describes (e.g. the price date), if the source gives one.",
    )
