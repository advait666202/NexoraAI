"""Shared Pydantic contracts for every lane (docs/Nexora_AI_Tech_Stack.md, section 6). Part A.

Only Advait writes here, and a change needs agreement from all three of us,
because the frontend types, the agents and the engine all depend on these
models. Import everything from this package: `from nexora.schemas import RunState`.

Units: money in AED, rates and weights as decimals (0.08 = 8%), probabilities
from 0 to 1, years as whole years, timestamps in UTC. Details in common.py.
"""

from nexora.schemas.assistant import (
    AssistantCitation,
    AssistantFigure,
    AssistantMessage,
    AssistantOption,
    AssistantReply,
    AssistantRequest,
    AssistantTool,
    AssistantTopic,
    TimingOptionKey,
)
from nexora.schemas.common import (
    AgentName,
    Currency,
    Evidence,
    GoalType,
    NexoraModel,
    RiskLevel,
)
from nexora.schemas.goal import Goal, InvestorProfile
from nexora.schemas.plan import PlanAssumptions, PlanPreview
from nexora.schemas.quant import (
    MonteCarloResult,
    RiskMetrics,
    SavingOption,
    StrategyCandidates,
    StrategyOption,
    ValidationIssue,
    ValidationReport,
    VolatilityModelInfo,
    YearPercentiles,
)
from nexora.schemas.research import (
    DataQualityReport,
    Financials,
    FundamentalAnalysis,
    IssuerFacts,
    MarketResearch,
    PriceSeries,
    SentimentEvidence,
    SentimentItem,
)
from nexora.schemas.run import (
    MAX_REVISIONS,
    Approval,
    DecisionRequest,
    RunState,
    Stage,
    StartRunResponse,
)

__all__ = [
    "MAX_REVISIONS",
    "AgentName",
    "Approval",
    "AssistantCitation",
    "AssistantFigure",
    "AssistantMessage",
    "AssistantOption",
    "AssistantReply",
    "AssistantRequest",
    "AssistantTool",
    "AssistantTopic",
    "Currency",
    "DataQualityReport",
    "DecisionRequest",
    "Evidence",
    "Financials",
    "FundamentalAnalysis",
    "Goal",
    "GoalType",
    "InvestorProfile",
    "IssuerFacts",
    "MarketResearch",
    "MonteCarloResult",
    "NexoraModel",
    "PlanAssumptions",
    "PlanPreview",
    "PriceSeries",
    "RiskLevel",
    "RiskMetrics",
    "RunState",
    "SavingOption",
    "SentimentEvidence",
    "SentimentItem",
    "Stage",
    "StartRunResponse",
    "StrategyCandidates",
    "StrategyOption",
    "TimingOptionKey",
    "ValidationIssue",
    "ValidationReport",
    "VolatilityModelInfo",
    "YearPercentiles",
]
