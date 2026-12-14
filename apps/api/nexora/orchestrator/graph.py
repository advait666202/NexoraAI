"""The LangGraph run: every agent, the quality gate, one bounded revision, and human approval.

    profiling
      -> market, fundamental, news (in parallel)
      -> quality_gate
      -> risk -> portfolio -> critic  (the critic may send the run back to risk once)
      -> human_review  (interrupt: the run waits for a person)
      -> report        (approve)  |  -> risk again (changes, at most once)

POST /api/v1/runs runs the graph until the human_review interrupt, as section 7 of
docs/Nexora_AI_Tech_Stack.md specifies; the decision route resumes it. Every figure comes from
nexora.engine through the agents; no node invents a number. With USE_STUBS=1 the agents that
are not built yet are replaced by the labelled stand-ins in nexora/agents/stubs.py; without
it, an agent that is not built yet fails the run with a message that says so.
"""

from __future__ import annotations

import operator
from collections.abc import Callable
from datetime import UTC, datetime
from functools import lru_cache
from typing import Annotated, Any, TypedDict
from uuid import uuid4

from langgraph.checkpoint.memory import InMemorySaver
from langgraph.checkpoint.serde.jsonplus import JsonPlusSerializer
from langgraph.graph import END, START, StateGraph
from langgraph.types import Command, interrupt

from nexora.config import get_settings
from nexora.engine.monte_carlo import simulate
from nexora.plan import planning_assumptions
from nexora.schemas import (
    MAX_REVISIONS,
    Approval,
    DataQualityReport,
    Evidence,
    FundamentalAnalysis,
    Goal,
    InvestorProfile,
    MarketResearch,
    MonteCarloResult,
    RiskMetrics,
    RunState,
    SentimentEvidence,
    StrategyCandidates,
    ValidationReport,
)
from nexora.store import AuditEntry, get_store


class RunNotFoundError(LookupError):
    """No run with this id in this deployment's checkpointer."""


class DecisionRejectedError(ValueError):
    """The decision cannot be applied in the run's current state (HTTP 409)."""


class ReportNotReadyError(ValueError):
    """The run has no report yet (HTTP 409)."""


class AgentNotBuiltError(RuntimeError):
    """An agent is still a placeholder and USE_STUBS is off."""


class GraphState(TypedDict, total=False):
    """RunState's fields, plus what only the graph needs."""

    run_id: str
    stage: str
    revision_count: int
    approval: Approval | None
    error: str | None
    goal: Goal
    investor_profile: InvestorProfile | None
    market_research: MarketResearch | None
    fundamental_analysis: FundamentalAnalysis | None
    sentiment_evidence: SentimentEvidence | None
    data_quality_report: DataQualityReport | None
    risk_metrics: RiskMetrics | None
    monte_carlo_result: MonteCarloResult | None
    strategy_candidates: StrategyCandidates | None
    validation_report: ValidationReport | None
    # The parallel research branches report failures here; the quality gate reads them.
    research_errors: Annotated[list[str], operator.add]
    report: dict[str, Any] | None
    # The goal fields the person actually sent. The checkpointer forgets which were left
    # out, so profiling gets the goal rebuilt from these to fill missing_fields.
    goal_fields: list[str]


RUN_FIELDS = tuple(RunState.model_fields)
LABELS = {
    "profiling": "Investor Profiling",
    "market": "Market Research",
    "fundamental": "Fundamental Research",
    "news": "News and Sentiment",
    "quality": "Quality gate",
    "risk": "Quantitative Risk",
    "portfolio": "Portfolio Strategy",
    "critic": "Validation and Critic",
}


def _now() -> datetime:
    return datetime.now(UTC)


def to_run_state(values: dict[str, Any]) -> RunState:
    """The public RunState from the graph's state (drops the graph-only keys)."""
    return RunState.model_validate({key: values.get(key) for key in RUN_FIELDS if key in values})


def _agent(name: str) -> Callable[[RunState], Any]:
    """The real agent, or its development stand-in when USE_STUBS=1 and one exists."""
    from nexora.agents import critic, fundamental, market, news, portfolio, profiling, risk, stubs
    from nexora.data import quality

    real: dict[str, Callable[[RunState], Any]] = {
        "profiling": profiling.run_profiling,
        "market": market.run_market,
        "fundamental": fundamental.run_fundamental,
        "news": news.run_news,
        "quality": quality.check_quality,
        "risk": risk.run_risk,
        "portfolio": portfolio.run_portfolio,
        "critic": critic.run_critic,
    }
    stand_ins: dict[str, Callable[[RunState], Any]] = {
        "market": stubs.run_market,
        "fundamental": stubs.run_fundamental,
        "news": stubs.run_news,
        "quality": stubs.check_quality,
        "portfolio": stubs.run_portfolio,
        "critic": stubs.run_critic,
    }
    if get_settings().use_stubs and name in stand_ins:
        return stand_ins[name]
    return real[name]


def _goal_as_sent(goal: Goal, state: GraphState) -> Goal:
    """The goal with only the fields the person sent marked as set (defaults fill the rest)."""
    return Goal.model_validate(goal.model_dump(include=set(state["goal_fields"])))


def _call(name: str, state: GraphState) -> Any:
    """Run one agent on the current RunState, record it in the audit trail, and return its model."""
    started = _now()
    run_state = to_run_state(state)
    if name == "profiling" and "goal_fields" in state:
        run_state = run_state.model_copy(update={"goal": _goal_as_sent(run_state.goal, state)})
    result = _agent(name)(run_state)
    if result is None:
        raise AgentNotBuiltError(
            f"the {LABELS[name]} agent is not built yet. Set USE_STUBS=1 to run with the "
            "labelled development stand-ins."
        )
    run_id = state["run_id"]
    store = get_store()
    evidence: list[Evidence] = list(getattr(result, "evidence", []) or [])
    model_info = getattr(result, "volatility_model", None)
    if model_info is not None:
        evidence.extend(model_info.evidence)
    if evidence and name in {"market", "fundamental", "news", "risk"}:
        store.add_evidence(run_id, name, evidence)
    store.add_audit_entry(
        AuditEntry(
            run_id=run_id,
            node=name,
            model=None,
            prompt_version=None,
            started_at=started,
            finished_at=_now(),
        )
    )
    return result


def _failed(name: str, exc: Exception) -> dict[str, Any]:
    return {"stage": "failed", "error": f"{LABELS.get(name, name)}: {exc}"}


# --- nodes -----------------------------------------------------------------------------


def profiling_node(state: GraphState) -> dict[str, Any]:
    try:
        return {"investor_profile": _call("profiling", state), "stage": "research"}
    except Exception as exc:  # noqa: BLE001 - every failure ends the run with its reason
        return _failed("profiling", exc)


def _research(name: str, field: str) -> Callable[[GraphState], dict[str, Any]]:
    def node(state: GraphState) -> dict[str, Any]:
        # Parallel branches never write `stage`: three writers in one step would conflict.
        try:
            return {field: _call(name, state)}
        except Exception as exc:  # noqa: BLE001
            return {"research_errors": [f"{LABELS[name]}: {exc}"]}

    node.__name__ = f"{name}_node"
    return node


def quality_gate_node(state: GraphState) -> dict[str, Any]:
    errors = state.get("research_errors") or []
    if errors:
        return {"stage": "failed", "error": "Research failed. " + " ".join(errors)}
    try:
        report: DataQualityReport = _call("quality", state)
    except Exception as exc:  # noqa: BLE001
        return _failed("quality", exc)
    if not report.passed:
        problems = [*report.stale_series, *report.missing_values, *report.currency_issues]
        reason = "; ".join(problems) or "the data did not pass the checks"
        return {
            "data_quality_report": report,
            "stage": "failed",
            "error": f"Quality gate: {reason}.",
        }
    return {"data_quality_report": report, "stage": "risk"}


def risk_node(state: GraphState) -> dict[str, Any]:
    try:
        metrics: RiskMetrics = _call("risk", state)
        goal = state["goal"]
        assumptions = planning_assumptions(goal)
        # The plan's own simulation at the planning assumptions: the same figures as the preview.
        plan_simulation = simulate(
            goal.current_savings,
            goal.monthly_saving,
            assumptions.annual_rate,
            assumptions.inflation,
            goal.years,
            assumptions.volatility,
            goal.target_amount,
        )
    except Exception as exc:  # noqa: BLE001
        return _failed("risk", exc)
    return {"risk_metrics": metrics, "monte_carlo_result": plan_simulation, "stage": "portfolio"}


def portfolio_node(state: GraphState) -> dict[str, Any]:
    try:
        return {"strategy_candidates": _call("portfolio", state), "stage": "critic"}
    except Exception as exc:  # noqa: BLE001
        return _failed("portfolio", exc)


def critic_node(state: GraphState) -> dict[str, Any]:
    try:
        report: ValidationReport = _call("critic", state)
    except Exception as exc:  # noqa: BLE001
        return _failed("critic", exc)
    revisions = state.get("revision_count", 0)
    if report.revision_requested and revisions < MAX_REVISIONS:
        return {"validation_report": report, "revision_count": revisions + 1, "stage": "risk"}
    return {"validation_report": report, "stage": "awaiting_approval"}


def human_review_node(state: GraphState) -> dict[str, Any]:
    """Waits for the person. Resumed by POST /runs/{run_id}/decision with their decision."""
    answer = interrupt({"run_id": state["run_id"], "stage": "awaiting_approval"})
    approval = Approval(decision=answer["decision"], note=answer.get("note", ""), decided_at=_now())
    if approval.decision == "approve":
        return {"approval": approval, "stage": "report"}
    return {
        "approval": approval,
        "stage": "changes_requested",
        "revision_count": state.get("revision_count", 0) + 1,
    }


def report_node(state: GraphState) -> dict[str, Any]:
    """The final report: the approved plan with every figure's evidence. No new figures."""
    run = to_run_state(state)
    report = {
        "run_id": run.run_id,
        "generated_at": _now().isoformat(),
        "goal": run.goal.model_dump(mode="json"),
        "approval": run.approval.model_dump(mode="json") if run.approval else None,
        "investor_profile": run.investor_profile.model_dump(mode="json")
        if run.investor_profile
        else None,
        "risk_metrics": run.risk_metrics.model_dump(mode="json") if run.risk_metrics else None,
        "monte_carlo_result": run.monte_carlo_result.model_dump(mode="json")
        if run.monte_carlo_result
        else None,
        "strategy_candidates": run.strategy_candidates.model_dump(mode="json")
        if run.strategy_candidates
        else None,
        "validation_report": run.validation_report.model_dump(mode="json")
        if run.validation_report
        else None,
        "data_quality_report": run.data_quality_report.model_dump(mode="json")
        if run.data_quality_report
        else None,
        "evidence": [record.model_dump(mode="json") for record in run.all_evidence()],
    }
    return {"report": report, "stage": "completed"}


# --- routing ---------------------------------------------------------------------------


def _after(next_node: str) -> Callable[[GraphState], str]:
    def route(state: GraphState) -> str:
        return END if state.get("stage") == "failed" else next_node

    return route


def _after_profiling(state: GraphState) -> list[str] | str:
    return END if state.get("stage") == "failed" else ["market", "fundamental", "news"]


def _after_critic(state: GraphState) -> str:
    stage = state.get("stage")
    if stage == "failed":
        return END
    return "risk" if stage == "risk" else "human_review"


def _after_review(state: GraphState) -> str:
    return "report" if state.get("stage") == "report" else "risk"


def build_graph(checkpointer: Any) -> Any:
    graph = StateGraph(GraphState)
    graph.add_node("profiling", profiling_node)
    graph.add_node("market", _research("market", "market_research"))
    graph.add_node("fundamental", _research("fundamental", "fundamental_analysis"))
    graph.add_node("news", _research("news", "sentiment_evidence"))
    graph.add_node("quality_gate", quality_gate_node)
    graph.add_node("risk", risk_node)
    graph.add_node("portfolio", portfolio_node)
    graph.add_node("critic", critic_node)
    graph.add_node("human_review", human_review_node)
    graph.add_node("report", report_node)

    graph.add_edge(START, "profiling")
    graph.add_conditional_edges(
        "profiling", _after_profiling, ["market", "fundamental", "news", END]
    )
    graph.add_edge(["market", "fundamental", "news"], "quality_gate")
    graph.add_conditional_edges("quality_gate", _after("risk"), ["risk", END])
    graph.add_conditional_edges("risk", _after("portfolio"), ["portfolio", END])
    graph.add_conditional_edges("portfolio", _after("critic"), ["critic", END])
    graph.add_conditional_edges("critic", _after_critic, ["risk", "human_review", END])
    graph.add_conditional_edges("human_review", _after_review, ["report", "risk"])
    graph.add_edge("report", END)
    return graph.compile(checkpointer=checkpointer)


def _serializer() -> JsonPlusSerializer:
    """Checkpoint serializer that may rebuild exactly the RunState models, and nothing else."""
    allowed = [
        (model.__module__, model.__name__)
        for model in (
            Goal,
            Approval,
            InvestorProfile,
            MarketResearch,
            FundamentalAnalysis,
            SentimentEvidence,
            DataQualityReport,
            RiskMetrics,
            MonteCarloResult,
            StrategyCandidates,
            ValidationReport,
        )
    ]
    return JsonPlusSerializer(allowed_msgpack_modules=allowed)


def _checkpointer() -> Any:
    """Postgres when DATABASE_URL is set (runs survive restarts), memory otherwise."""
    settings = get_settings()
    if not settings.database_url:
        return InMemorySaver(serde=_serializer())
    from langgraph.checkpoint.postgres import PostgresSaver

    from nexora.store.db import open_pool

    saver = PostgresSaver(open_pool(settings.database_url), serde=_serializer())
    saver.setup()
    return saver


@lru_cache(maxsize=1)
def get_graph() -> Any:
    """The compiled graph of this process, with its checkpointer."""
    return build_graph(_checkpointer())


# --- what the routes call --------------------------------------------------------------


def _config(run_id: str) -> dict[str, Any]:
    return {"configurable": {"thread_id": run_id}}


def _values(run_id: str) -> dict[str, Any]:
    snapshot = get_graph().get_state(_config(run_id))
    if not snapshot.values:
        raise RunNotFoundError(run_id)
    return dict(snapshot.values)


def start_run(goal: Goal) -> RunState:
    """Start a run and run it until it waits for a person (or fails). Returns its state."""
    run_id = str(uuid4())
    get_store().save_goal(run_id, goal)
    initial: GraphState = {
        "run_id": run_id,
        "goal": goal,
        "stage": "profiling",
        "revision_count": 0,
        "approval": None,
        "error": None,
        "research_errors": [],
        "report": None,
        "goal_fields": sorted(goal.model_fields_set),
    }
    get_graph().invoke(initial, _config(run_id))
    return get_run(run_id)


def get_run(run_id: str) -> RunState:
    return to_run_state(_values(run_id))


def decide(run_id: str, decision: str, note: str = "") -> RunState:
    """Apply the person's decision and resume the run.

    Raises:
        RunNotFoundError: unknown run.
        DecisionRejectedError: the run is not waiting for a decision, its validation did not
            pass, or changes are asked for after the one revision was used.
    """
    run = get_run(run_id)
    if run.stage != "awaiting_approval":
        raise DecisionRejectedError(f"The run is not waiting for a decision (stage '{run.stage}').")
    if not run.validation_report or not run.validation_report.passed:
        raise DecisionRejectedError("The run's validation has not passed, so it cannot be decided.")
    if decision == "changes" and run.revision_count >= MAX_REVISIONS:
        raise DecisionRejectedError(
            f"The run already used its {MAX_REVISIONS} revision. Approve it or start a new run."
        )
    get_graph().invoke(Command(resume={"decision": decision, "note": note}), _config(run_id))
    return get_run(run_id)


def get_report(run_id: str) -> dict[str, Any]:
    values = _values(run_id)
    if values.get("stage") != "completed" or not values.get("report"):
        raise ReportNotReadyError(
            f"The report is ready once the run is approved (stage '{values.get('stage')}')."
        )
    return values["report"]


def list_evidence(run_id: str) -> list[Evidence]:
    return get_run(run_id).all_evidence()
