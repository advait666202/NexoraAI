"""RunState: everything one agent run knows, shared by every node of the graph. Orchestrator."""

from typing import Literal

from pydantic import AwareDatetime, Field

from nexora.schemas.common import Evidence, NexoraModel
from nexora.schemas.goal import Goal, InvestorProfile
from nexora.schemas.quant import (
    MonteCarloResult,
    RiskMetrics,
    StrategyCandidates,
    ValidationReport,
)
from nexora.schemas.research import (
    DataQualityReport,
    FundamentalAnalysis,
    MarketResearch,
    SentimentEvidence,
)

MAX_REVISIONS = 1

Stage = Literal[
    "queued",
    "profiling",
    "research",
    "quality_gate",
    "risk",
    "portfolio",
    "critic",
    "awaiting_approval",
    "report",
    "completed",
    "changes_requested",
    "failed",
]


class Approval(NexoraModel):
    """The person's decision at human review. Its decision and note are the body of
    POST /api/v1/runs/{run_id}/decision."""

    decision: Literal["approve", "changes"] = Field(
        description="'approve' to finish the report, 'changes' to ask for changes."
    )
    note: str = Field(default="", max_length=2000, description="Optional comment from the person.")
    decided_at: AwareDatetime | None = Field(
        default=None, description="When the decision was made (UTC). Set by the server."
    )


class DecisionRequest(NexoraModel):
    """Body of POST /api/v1/runs/{run_id}/decision. The server adds decided_at."""

    decision: Literal["approve", "changes"] = Field(
        description="'approve' to finish the report, 'changes' to ask for changes."
    )
    note: str = Field(default="", max_length=2000, description="Optional comment from the person.")


class StartRunResponse(NexoraModel):
    """Response of POST /api/v1/runs. Read the run itself with GET /api/v1/runs/{run_id}."""

    run_id: str = Field(min_length=1, description="Id of the new run (a UUID).")


class RunState(NexoraModel):
    """The shared state of one run. Each agent reads it and returns only its own model;
    the orchestrator writes that model into the matching field below."""

    run_id: str = Field(min_length=1, description="Unique id of the run (a UUID).")
    stage: Stage = Field(default="queued", description="Step the run is at now.")
    revision_count: int = Field(
        default=0,
        ge=0,
        le=MAX_REVISIONS,
        description="Revisions the critic has asked for so far. At most 1.",
    )
    approval: Approval | None = Field(
        default=None, description="The person's decision; None until they decide."
    )
    error: str | None = Field(default=None, description="What went wrong, when stage is 'failed'.")

    goal: Goal = Field(description="The investor's goal that started the run.")
    investor_profile: InvestorProfile | None = Field(default=None, description="Profiling agent.")
    market_research: MarketResearch | None = Field(default=None, description="Market agent.")
    fundamental_analysis: FundamentalAnalysis | None = Field(
        default=None, description="Fundamental agent."
    )
    sentiment_evidence: SentimentEvidence | None = Field(default=None, description="News agent.")
    data_quality_report: DataQualityReport | None = Field(default=None, description="Quality gate.")
    risk_metrics: RiskMetrics | None = Field(default=None, description="Risk agent.")
    monte_carlo_result: MonteCarloResult | None = Field(
        default=None, description="Engine simulation for the plan."
    )
    strategy_candidates: StrategyCandidates | None = Field(
        default=None, description="Portfolio agent."
    )
    validation_report: ValidationReport | None = Field(default=None, description="Critic agent.")

    def all_evidence(self) -> list[Evidence]:
        """Every evidence record in the run, each source_id once, in the order the agents ran."""
        seen: set[str] = set()
        collected: list[Evidence] = []
        for part in (self.market_research, self.fundamental_analysis, self.sentiment_evidence):
            for record in part.evidence if part else []:
                if record.source_id not in seen:
                    seen.add(record.source_id)
                    collected.append(record)
        model = self.risk_metrics.volatility_model if self.risk_metrics else None
        for record in model.evidence if model else []:
            if record.source_id not in seen:
                seen.add(record.source_id)
                collected.append(record)
        return collected
