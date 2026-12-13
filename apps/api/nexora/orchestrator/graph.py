"""The LangGraph graph of one run. Part A: Advait.

profiling → research (market, fundamental and news in parallel) → quality_gate → risk →
portfolio → critic → (one revision back to research, at most) → human_review, which stops
the run with interrupt() until a person decides → report.

Each node runs one agent, writes only that agent's field plus the stage, saves the agent's
evidence to the evidence store and one row to the audit trail. `stage` always names the step
the run is at: after the critic it is 'awaiting_approval' while the graph waits.

If a node raises, the run stops with stage 'failed' and a plain error naming the step; the
details go to the server log, never to the response.
"""

from __future__ import annotations

import logging
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

from langgraph.checkpoint.base import BaseCheckpointSaver
from langgraph.graph import END, START, StateGraph
from langgraph.graph.state import CompiledStateGraph
from langgraph.types import interrupt

from nexora.agents.critic import plan_simulation_inputs, run_critic
from nexora.agents.fundamental import run_fundamental
from nexora.agents.market import run_market
from nexora.agents.news import run_news
from nexora.agents.profiling import run_profiling
from nexora.agents.risk import run_risk
from nexora.data.quality import check_quality
from nexora.engine.monte_carlo import simulate
from nexora.plan import ENGINE_PUBLISHER, MC_SOURCE
from nexora.schemas import (
    MAX_REVISIONS,
    AgentName,
    Approval,
    DataQualityReport,
    Evidence,
    FundamentalAnalysis,
    InvestorProfile,
    MarketResearch,
    MonteCarloResult,
    RiskMetrics,
    RunState,
    SentimentEvidence,
    StrategyCandidates,
    ValidationReport,
)
from nexora.store import AuditEntry, Store, ToolCall

logger = logging.getLogger(__name__)

STEP_NAMES = {
    "profiling": "investor profiling",
    "research": "research",
    "quality_gate": "quality gate",
    "risk": "risk analysis",
    "portfolio": "portfolio strategy",
    "critic": "validation and critique",
    "report": "report",
}


def portfolio_not_built(state: RunState) -> StrategyCandidates | None:
    """Stand-in until Part C's portfolio agent (agents/portfolio.py) is merged: no options.

    It never invents allocations. The critic reports that no options were built, and why.
    """
    del state
    return None


@dataclass(frozen=True)
class Agents:
    """The functions the graph calls, one per agent. Tests swap in their own."""

    profiling: Callable[[RunState], InvestorProfile] = run_profiling
    market: Callable[[RunState], MarketResearch] = run_market
    fundamental: Callable[[RunState], FundamentalAnalysis] = run_fundamental
    news: Callable[[RunState], SentimentEvidence] = run_news
    quality: Callable[[RunState], DataQualityReport] = check_quality
    risk: Callable[[RunState], RiskMetrics] = run_risk
    portfolio: Callable[[RunState], StrategyCandidates | None] = portfolio_not_built
    critic: Callable[[RunState], ValidationReport] = run_critic


def plan_evidence(result: MonteCarloResult, state: RunState, at: datetime) -> list[Evidence]:
    """Engine records for the run's own Monte Carlo figures (source_id 'run:...')."""
    inputs = plan_simulation_inputs(state)
    target = f"AED {state.goal.target_amount:,.0f}"
    used = (
        f"Planning assumptions: {inputs['annual_rate']:.1%} return, {inputs['inflation']:.1%} "
        f"inflation, {inputs['volatility']:.1%} volatility a year."
    )
    claims = {
        "p_goal_real": f"Share of simulated paths reaching {target} in today's money: "
        f"{result.p_goal_real:.1%}. {used}",
        "p_goal_nominal": f"Share of simulated paths reaching {target} before inflation: "
        f"{result.p_goal_nominal:.1%}. {used}",
        "median_real": f"Median value after {state.goal.years} years in today's money: "
        f"AED {result.median_real:,.0f}. {used}",
    }
    return [
        Evidence(
            source_id=f"run:{field}",
            claim=claim,
            source_name=MC_SOURCE,
            publisher=ENGINE_PUBLISHER,
            url=None,
            retrieved_at=at,
        )
        for field, claim in claims.items()
    ]


NodeWork = Callable[[RunState], tuple[dict[str, Any], list[str]]]


def build_graph(
    *,
    store: Store,
    checkpointer: BaseCheckpointSaver,
    agents: Agents | None = None,
    clock: Callable[[], datetime] | None = None,
) -> CompiledStateGraph:
    """Compile the run graph with its store, checkpointer and agents."""
    use = agents or Agents()
    now = clock or (lambda: datetime.now(UTC))

    def save_evidence(run_id: str, agent: AgentName, evidence: list[Evidence]) -> None:
        if evidence:
            store.add_evidence(run_id, agent, evidence)

    def node(name: str, work: NodeWork) -> Callable[[RunState], dict[str, Any]]:
        def run(state: RunState) -> dict[str, Any]:
            started = now()
            try:
                update, tools = work(state)
            except Exception:
                logger.exception("Run %s: the %s node failed", state.run_id, name)
                update = {
                    "stage": "failed",
                    "error": f"The {STEP_NAMES[name]} step failed, so the analysis stopped. "
                    "Start a new analysis from Setup.",
                }
                tools = []
            store.add_audit_entry(
                AuditEntry(
                    run_id=state.run_id,
                    node=name,
                    tool_calls=[ToolCall(name=tool) for tool in tools],
                    started_at=started,
                    finished_at=max(now(), started),
                )
            )
            return update

        return run

    def profiling(state: RunState) -> tuple[dict[str, Any], list[str]]:
        return {"investor_profile": use.profiling(state), "stage": "research"}, []

    def research(state: RunState) -> tuple[dict[str, Any], list[str]]:
        with ThreadPoolExecutor(max_workers=3) as pool:  # the three agents run in parallel
            market = pool.submit(use.market, state)
            fundamental = pool.submit(use.fundamental, state)
            news = pool.submit(use.news, state)
            results = market.result(), fundamental.result(), news.result()
        save_evidence(state.run_id, "market", results[0].evidence)
        save_evidence(state.run_id, "fundamental", results[1].evidence)
        save_evidence(state.run_id, "news", results[2].evidence)
        update = {
            "market_research": results[0],
            "fundamental_analysis": results[1],
            "sentiment_evidence": results[2],
            "stage": "quality_gate",
        }
        return update, ["agents.market", "agents.fundamental", "agents.news"]

    def quality_gate(state: RunState) -> tuple[dict[str, Any], list[str]]:
        return {"data_quality_report": use.quality(state), "stage": "risk"}, []

    def risk(state: RunState) -> tuple[dict[str, Any], list[str]]:
        gate = state.data_quality_report
        metrics = use.risk(state) if gate is not None and gate.passed else None
        result = simulate(**plan_simulation_inputs(state))
        model = metrics.volatility_model if metrics else None
        save_evidence(state.run_id, "risk", model.evidence if model else [])
        save_evidence(state.run_id, "risk", plan_evidence(result, state, now()))
        tools = ["engine.fit_garch", "engine.simulate"] if metrics else ["engine.simulate"]
        update = {"risk_metrics": metrics, "monte_carlo_result": result, "stage": "portfolio"}
        return update, tools

    def portfolio(state: RunState) -> tuple[dict[str, Any], list[str]]:
        return {"strategy_candidates": use.portfolio(state), "stage": "critic"}, []

    def critic(state: RunState) -> tuple[dict[str, Any], list[str]]:
        report = use.critic(state)
        # The graph enforces the limit itself: a critic asking again gets the review instead.
        if report.revision_requested and state.revision_count < MAX_REVISIONS:
            update = {
                "validation_report": report,
                "revision_count": state.revision_count + 1,
                "stage": "research",
            }
            return update, ["engine.simulate"]
        return {"validation_report": report, "stage": "awaiting_approval"}, ["engine.simulate"]

    def human_review(state: RunState) -> dict[str, Any]:
        # Not wrapped by node(): interrupt() stops the graph by raising, and must not be caught.
        decision = interrupt({"run_id": state.run_id, "stage": "awaiting_approval"})
        started = now()
        approval = Approval(
            decision=decision["decision"],
            note=decision.get("note", ""),
            decided_at=decision["decided_at"],
        )
        store.add_audit_entry(
            AuditEntry(
                run_id=state.run_id, node="human_review", started_at=started, finished_at=now()
            )
        )
        stage = "report" if approval.decision == "approve" else "changes_requested"
        return {"approval": approval, "stage": stage}

    def report(state: RunState) -> tuple[dict[str, Any], list[str]]:
        del state  # GET /runs/{id}/report builds the report from the approved state.
        return {"stage": "completed"}, []

    def then(next_node: str) -> Callable[[RunState], str]:
        return lambda state: END if state.stage == "failed" else next_node

    def after_critic(state: RunState) -> str:
        if state.stage == "failed":
            return END
        return "research" if state.stage == "research" else "human_review"

    def after_review(state: RunState) -> str:
        return "report" if state.stage == "report" else END

    builder = StateGraph(RunState)
    for name, work in (
        ("profiling", profiling),
        ("research", research),
        ("quality_gate", quality_gate),
        ("risk", risk),
        ("portfolio", portfolio),
        ("critic", critic),
        ("report", report),
    ):
        builder.add_node(name, node(name, work))
    builder.add_node("human_review", human_review)

    builder.add_edge(START, "profiling")
    for before, after in (
        ("profiling", "research"),
        ("research", "quality_gate"),
        ("quality_gate", "risk"),
        ("risk", "portfolio"),
        ("portfolio", "critic"),
    ):
        builder.add_conditional_edges(before, then(after), [after, END])
    builder.add_conditional_edges("critic", after_critic, ["research", "human_review", END])
    builder.add_conditional_edges("human_review", after_review, ["report", END])
    builder.add_edge("report", END)
    return builder.compile(checkpointer=checkpointer)
