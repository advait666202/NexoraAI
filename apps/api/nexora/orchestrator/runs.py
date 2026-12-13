"""Runs: start one, read it, record the person's decision, and read its report and evidence.

Part A: Advait. The routes in main.py call these. A run is one LangGraph thread (thread_id =
run_id): POST /runs runs the graph up to the human-review interrupt before it answers
(docs/Nexora_AI_Tech_Stack.md, section 7), so the run is already waiting for review, or has
failed with a reason, when its id is returned.
"""

from __future__ import annotations

import threading
import uuid
from collections.abc import Callable
from datetime import UTC, datetime
from functools import lru_cache
from typing import Any

from langgraph.graph.state import CompiledStateGraph
from langgraph.types import Command
from pydantic import AwareDatetime, Field

from nexora.agents.critic import plan_simulation_inputs
from nexora.config import get_settings
from nexora.orchestrator.checkpoint import make_checkpointer
from nexora.orchestrator.graph import build_graph
from nexora.plan import planning_assumptions
from nexora.schemas import (
    Approval,
    DataQualityReport,
    DecisionRequest,
    Goal,
    MonteCarloResult,
    NexoraModel,
    PlanAssumptions,
    RiskMetrics,
    RunState,
    StrategyCandidates,
    ValidationReport,
)
from nexora.store import EvidenceRecord, PostgresStore, Store, get_store

DISCLAIMER = "Decision support only. Not regulated financial advice."


class RunNotFoundError(LookupError):
    """No run has this id (or it was lost with an in-memory process)."""


class RunConflictError(RuntimeError):
    """The run is not at a stage where this request makes sense."""


class RunReport(NexoraModel):
    """Body of GET /api/v1/runs/{run_id}/report: the approved plan with every figure's evidence."""

    run_id: str = Field(min_length=1, description="Id of the run.")
    goal: Goal = Field(description="The goal the run analysed.")
    approval: Approval = Field(description="The person's approval, with its time.")
    assumptions: PlanAssumptions = Field(
        description="Return, inflation and volatility behind monte_carlo_result."
    )
    monte_carlo_result: MonteCarloResult = Field(description="The plan's Monte Carlo result.")
    risk_metrics: RiskMetrics | None = Field(
        default=None, description="Risk measured from market data; None when none was usable."
    )
    strategy_candidates: StrategyCandidates | None = Field(
        default=None, description="Plan options; None when none were built."
    )
    data_quality_report: DataQualityReport | None = Field(
        default=None, description="What the quality gate found."
    )
    validation_report: ValidationReport | None = Field(
        default=None, description="What the critic found."
    )
    coverage_gaps: list[str] = Field(
        default_factory=list, description="Data the research agents could not provide."
    )
    evidence: list[EvidenceRecord] = Field(
        default_factory=list, description="Every evidence record of the run, in the order saved."
    )
    disclaimer: str = Field(default=DISCLAIMER, description="Shown with every report.")
    generated_at: AwareDatetime = Field(description="When this report was put together (UTC).")


def _config(run_id: str) -> dict[str, Any]:
    return {"configurable": {"thread_id": run_id}}


class Runs:
    """The runs of this process's graph and store."""

    def __init__(
        self,
        graph: CompiledStateGraph,
        store: Store,
        clock: Callable[[], datetime] | None = None,
        new_id: Callable[[], str] | None = None,
    ) -> None:
        self._graph = graph
        self._store = store
        self._now = clock or (lambda: datetime.now(UTC))
        self._new_id = new_id or (lambda: str(uuid.uuid4()))
        # One decision at a time in this process, so two clicks cannot both resume a run.
        self._deciding = threading.Lock()

    def start(self, goal: Goal) -> RunState:
        """Save the goal (encrypted), then run the graph until the review or a failure."""
        run_id = self._new_id()
        self._store.save_goal(run_id, goal)
        self._graph.invoke(RunState(run_id=run_id, goal=goal), _config(run_id))
        return self.get(run_id)

    def get(self, run_id: str) -> RunState:
        values = self._graph.get_state(_config(run_id)).values
        if not values:
            raise RunNotFoundError(run_id)
        return RunState.model_validate(values)

    def decide(self, run_id: str, body: DecisionRequest) -> RunState:
        """Record the decision and resume the graph: 'approve' finishes the report."""
        with self._deciding:
            state = self.get(run_id)
            if state.stage != "awaiting_approval":
                raise RunConflictError(
                    f"The run is at stage {state.stage!r}, not awaiting approval."
                )
            resume = {"decision": body.decision, "note": body.note, "decided_at": self._now()}
            self._graph.invoke(Command(resume=resume), _config(run_id))
            return self.get(run_id)

    def evidence(self, run_id: str) -> list[EvidenceRecord]:
        self.get(run_id)  # 404 for an unknown run, not an empty list
        return self._store.list_evidence(run_id)

    def report(self, run_id: str) -> RunReport:
        state = self.get(run_id)
        if state.stage != "completed" or state.approval is None or state.monte_carlo_result is None:
            raise RunConflictError("The report is ready once the plan has been approved.")
        inputs = plan_simulation_inputs(state)
        base = planning_assumptions(state.goal)
        gaps = [
            gap
            for part in (state.market_research, state.fundamental_analysis)
            for gap in (part.coverage_gaps if part else [])
        ]
        return RunReport(
            run_id=state.run_id,
            goal=state.goal,
            approval=state.approval,
            assumptions=PlanAssumptions(
                annual_rate=base.annual_rate,
                inflation=base.inflation,
                volatility=float(inputs["volatility"]),
            ),
            monte_carlo_result=state.monte_carlo_result,
            risk_metrics=state.risk_metrics,
            strategy_candidates=state.strategy_candidates,
            data_quality_report=state.data_quality_report,
            validation_report=state.validation_report,
            coverage_gaps=gaps,
            evidence=self._store.list_evidence(run_id),
            generated_at=self._now(),
        )


@lru_cache(maxsize=1)
def get_runs() -> Runs:
    """The one Runs of this process, on its store and checkpointer."""
    store = get_store()
    pool = store.pool if isinstance(store, PostgresStore) else None
    graph = build_graph(store=store, checkpointer=make_checkpointer(get_settings(), pool))
    return Runs(graph, store)
