"""Orchestrator tests. Part A.

The run reaches the approval interrupt, "approve" resumes it to the report, the critic gets
at most one revision, a person gets at most one revision, the quality gate stops bad data,
and an agent that is not built yet fails the run unless USE_STUBS is on. Everything runs with
the stub agents and the in-memory checkpointer.
"""

from __future__ import annotations

import pytest

from nexora.agents import critic, fundamental, market
from nexora.config import get_settings
from nexora.orchestrator import (
    DecisionRejectedError,
    ReportNotReadyError,
    RunNotFoundError,
    decide,
    get_graph,
    get_report,
    get_run,
    list_evidence,
    start_run,
)
from nexora.plan import preview_plan
from nexora.schemas import Goal, MarketResearch, ValidationIssue, ValidationReport
from nexora.store import get_store

BASE_CASE = Goal(
    goal_type="retirement",
    target_amount=1_000_000,
    years=20,
    current_savings=50_000,
    monthly_saving=2_500,
    risk_comfort="balanced",
    exclusions=[],
)


def _reset() -> None:
    get_settings.cache_clear()
    get_graph.cache_clear()
    get_store.cache_clear()


@pytest.fixture(autouse=True)
def with_stubs(monkeypatch):
    monkeypatch.setenv("USE_STUBS", "1")
    monkeypatch.delenv("DATABASE_URL", raising=False)
    _reset()
    yield
    _reset()


def test_run_waits_for_review_with_every_part_filled():
    run = start_run(BASE_CASE)
    assert run.stage == "awaiting_approval"
    assert run.error is None
    assert run.revision_count == 0
    for field in (
        "investor_profile",
        "market_research",
        "fundamental_analysis",
        "sentiment_evidence",
        "data_quality_report",
        "risk_metrics",
        "monte_carlo_result",
        "strategy_candidates",
        "validation_report",
    ):
        assert getattr(run, field) is not None, field
    assert run.validation_report.passed
    assert run.sentiment_evidence.status == "unavailable"
    assert get_run(run.run_id) == run


def test_plan_simulation_matches_the_preview():
    run = start_run(BASE_CASE)
    preview = preview_plan(BASE_CASE)
    assert run.monte_carlo_result.p_goal_real == preview.p_goal_real
    assert run.monte_carlo_result.p_goal_nominal == preview.p_goal_nominal


def test_synthetic_prices_are_labelled_as_synthetic():
    run = start_run(BASE_CASE)
    research = run.market_research
    assert [series.symbol for series in research.benchmarks] == [market.SYNTHETIC_SYMBOL]
    assert any("not market data" in gap for gap in research.coverage_gaps)
    record = next(e for e in research.evidence if e.source_id == "market:synthetic-series")
    assert "synthetic" in record.source_name.lower()
    assert record.url is None
    assert "synthetic" in " ".join(run.data_quality_report.licence_notes).lower()


def test_approve_finishes_the_report():
    run = start_run(BASE_CASE)
    with pytest.raises(ReportNotReadyError):
        get_report(run.run_id)
    done = decide(run.run_id, "approve", "Looks right.")
    assert done.stage == "completed"
    assert done.approval.decision == "approve"
    assert done.approval.note == "Looks right."
    assert done.approval.decided_at is not None
    report = get_report(run.run_id)
    assert report["run_id"] == run.run_id
    assert report["goal"]["target_amount"] == 1_000_000
    assert report["approval"]["decision"] == "approve"
    assert {record["source_id"] for record in report["evidence"]} == {
        record.source_id for record in list_evidence(run.run_id)
    }


def test_one_revision_then_changes_are_refused():
    run = start_run(BASE_CASE)
    revised = decide(run.run_id, "changes", "Try again.")
    assert revised.stage == "awaiting_approval"
    assert revised.revision_count == 1
    assert revised.approval.decision == "changes"
    with pytest.raises(DecisionRejectedError, match="revision"):
        decide(run.run_id, "changes")
    assert decide(run.run_id, "approve").stage == "completed"


def test_decisions_only_while_waiting_for_review():
    run = start_run(BASE_CASE)
    decide(run.run_id, "approve")
    with pytest.raises(DecisionRejectedError, match="not waiting"):
        decide(run.run_id, "approve")


def test_unknown_run():
    with pytest.raises(RunNotFoundError):
        get_run("no-such-run")
    with pytest.raises(RunNotFoundError):
        decide("no-such-run", "approve")
    with pytest.raises(RunNotFoundError):
        get_report("no-such-run")


def test_critic_gets_at_most_one_revision(monkeypatch):
    calls = []

    def always_wants_a_revision(state):
        calls.append(state.revision_count)
        return ValidationReport(
            passed=True,
            issues=[ValidationIssue(type="critique", detail="Check again.", agent_to_rerun="risk")],
            revision_requested=True,
        )

    monkeypatch.setattr(critic, "run_critic", always_wants_a_revision)
    run = start_run(BASE_CASE)
    assert calls == [0, 1]
    assert run.revision_count == 1
    assert run.stage == "awaiting_approval"
    with pytest.raises(DecisionRejectedError, match="revision"):
        decide(run.run_id, "changes")


def test_validation_that_did_not_pass_cannot_be_approved(monkeypatch):
    monkeypatch.setattr(
        critic,
        "run_critic",
        lambda state: ValidationReport(passed=False, issues=[], revision_requested=False),
    )
    run = start_run(BASE_CASE)
    assert run.stage == "awaiting_approval"
    with pytest.raises(DecisionRejectedError, match="validation"):
        decide(run.run_id, "approve")


def test_quality_gate_stops_a_run_without_data(monkeypatch):
    monkeypatch.setattr(market, "run_market", lambda state: MarketResearch(coverage_gaps=["none"]))
    run = start_run(BASE_CASE)
    assert run.stage == "failed"
    assert run.error.startswith("Quality gate")
    assert run.risk_metrics is None
    assert run.data_quality_report is not None and not run.data_quality_report.passed


def test_a_failing_research_branch_fails_the_run(monkeypatch):
    def broken(state):
        raise RuntimeError("Bayanat timed out")

    monkeypatch.setattr(fundamental, "run_fundamental", broken)
    run = start_run(BASE_CASE)
    assert run.stage == "failed"
    assert "Fundamental Research: Bayanat timed out" in run.error


def test_without_stubs_every_agent_is_real_and_the_run_reaches_review(monkeypatch):
    monkeypatch.setenv("USE_STUBS", "0")
    _reset()
    run = start_run(BASE_CASE)
    assert run.stage == "awaiting_approval"
    assert run.data_quality_report.passed is True
    assert run.validation_report.passed is True


def test_an_agent_that_is_not_built_fails_the_run(monkeypatch):
    monkeypatch.setenv("USE_STUBS", "0")
    _reset()
    monkeypatch.setattr(critic, "run_critic", lambda state: None)
    run = start_run(BASE_CASE)
    assert run.stage == "failed"
    assert "not built yet" in run.error


def test_evidence_is_saved_in_the_store():
    run = start_run(BASE_CASE)
    stored = {record.source_id for record in get_store().list_evidence(run.run_id)}
    assert "market:synthetic-series" in stored
    assert get_store().load_goal(run.run_id) == BASE_CASE
    nodes = [entry.node for entry in get_store().list_audit_entries(run.run_id)]
    assert {
        "profiling",
        "market",
        "fundamental",
        "news",
        "quality",
        "risk",
        "portfolio",
        "critic",
    } <= set(nodes)
