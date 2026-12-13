"""Orchestrator tests: the run graph, the runs service and the checkpoint encryption.

Part A: Advait. Every run uses the in-memory store and an encrypted in-memory checkpointer,
with the real agents unless a test swaps one. The Postgres test runs only when
TEST_DATABASE_URL points at a throwaway database (CI starts one). Never point it at the Neon
database: the test writes rows and then deletes them.
"""

from __future__ import annotations

import base64
import logging
import math
import os
import uuid
from collections.abc import Callable
from dataclasses import replace
from datetime import UTC, date, datetime, timedelta

import numpy as np
import pytest
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.checkpoint.serde import jsonplus

from nexora.agents.critic import NEWS_GAP, RISK_EVIDENCE_IDS
from nexora.agents.fundamental import COMPANY_GAP
from nexora.agents.market import MACRO_GAP, PRICES_GAP
from nexora.config import Settings
from nexora.data.quality import NO_PRICES, check_quality
from nexora.engine.monte_carlo import simulate
from nexora.orchestrator import (
    DISCLAIMER,
    Agents,
    RunConflictError,
    RunNotFoundError,
    Runs,
    build_graph,
)
from nexora.orchestrator.checkpoint import (
    AesGcmCipher,
    CheckpointDecryptionError,
    checkpoint_key,
    derive_key,
    make_checkpointer,
    make_serde,
    schema_types,
)
from nexora.plan import ENGINE_PUBLISHER, MC_SOURCE, preview_plan, simulation_inputs
from nexora.schemas import (
    DecisionRequest,
    Goal,
    MarketResearch,
    PriceSeries,
    RunState,
    ValidationIssue,
    ValidationReport,
)
from nexora.store import EncryptionKeyError, GoalCipher, MemoryStore, PostgresStore
from nexora.store.crypto import decode_key

TEST_DATABASE_URL = os.environ.get("TEST_DATABASE_URL", "")
needs_postgres = pytest.mark.skipif(not TEST_DATABASE_URL, reason="TEST_DATABASE_URL is not set")

T0 = datetime(2026, 12, 13, 9, 0, tzinfo=UTC)
DAY = date(2026, 12, 11)  # the trading date of the injected price series
GOAL = Goal(
    goal_type="retirement",
    target_amount=1_000_000,
    years=20,
    current_savings=50_000,
    monthly_saving=2_500,
    risk_comfort="balanced",
)
PLAN_EVIDENCE_IDS = ["run:p_goal_real", "run:p_goal_nominal", "run:median_real"]
FIRST_PASS = ["profiling", "research", "quality_gate", "risk", "portfolio", "critic"]
NO_OPTIONS = (
    "No plan options were built: the portfolio agent needs asset prices, and none were fetched."
)


class Clock:
    """A clock that moves on one second each time it is read, so audit rows sort in order."""

    def __init__(self) -> None:
        self.at = T0

    def __call__(self) -> datetime:
        self.at += timedelta(seconds=1)
        return self.at


def make_runs(
    agents: Agents | None = None,
    *,
    store: MemoryStore | None = None,
    saver: InMemorySaver | None = None,
) -> tuple[Runs, MemoryStore]:
    store = store or MemoryStore(GoalCipher(os.urandom(32)))
    saver = saver or InMemorySaver(serde=make_serde(os.urandom(32)))
    clock = Clock()
    graph = build_graph(store=store, checkpointer=saver, agents=agents, clock=clock)
    return Runs(graph, store, clock=clock), store


def audit_nodes(store: MemoryStore, run_id: str) -> list[str]:
    return [entry.node for entry in store.list_audit_entries(run_id)]


def daily_returns(n: int = 500, seed: int = 7) -> list[float]:
    """Simple daily returns from a seeded GARCH(1,1)-t process, like test_engine_risk.py."""
    rng = np.random.default_rng(seed)
    omega, alpha, beta, nu = 0.02, 0.08, 0.90, 6.0
    variance = omega / (1 - alpha - beta)
    scale = math.sqrt((nu - 2) / nu)
    returns = []
    for _ in range(n):
        shock = math.sqrt(variance) * rng.standard_t(nu) * scale
        returns.append((0.03 + shock) / 100)
        variance = omega + alpha * shock**2 + beta * variance
    return returns


def priced_agents(data_date: date) -> Agents:
    """Agents whose market research has one index with 500 daily returns, checked on DAY."""
    series = PriceSeries(
        symbol="FADGI", last_price=10_000, data_date=data_date, daily_returns=daily_returns()
    )
    return Agents(
        market=lambda state: MarketResearch(benchmarks=[series]),
        quality=lambda state: check_quality(state, today=DAY),
    )


# --- the default run (no market data connected) -------------------------------------------


def test_run_stops_at_the_review_with_every_part_filled():
    runs, _ = make_runs()

    state = runs.start(GOAL)

    assert state.stage == "awaiting_approval"
    assert state.revision_count == 0
    assert state.error is None
    assert state.approval is None
    assert state.goal == GOAL
    profile = state.investor_profile
    assert (profile.risk_band, profile.volatility_assumption, profile.missing_fields) == (
        "balanced",
        0.15,
        [],
    )
    assert state.market_research.coverage_gaps == [PRICES_GAP, MACRO_GAP]
    assert state.market_research.assets == state.market_research.benchmarks == []
    assert state.fundamental_analysis.coverage_gaps == [COMPANY_GAP]
    assert state.sentiment_evidence.status == "unavailable"
    assert state.data_quality_report.passed is False
    assert state.data_quality_report.missing_values == [NO_PRICES]
    assert state.risk_metrics is None
    assert state.strategy_candidates is None


def test_run_figures_come_from_the_engine_and_match_the_preview():
    runs, _ = make_runs()

    state = runs.start(GOAL)

    assert state.monte_carlo_result == simulate(**simulation_inputs(GOAL))
    assert state.monte_carlo_result.p_goal_real == preview_plan(GOAL).p_goal_real


def test_critic_reports_every_gap_without_asking_for_a_revision():
    runs, _ = make_runs()

    report = runs.start(GOAL).validation_report

    assert report.passed is False
    assert report.revision_requested is False
    assert {issue.type for issue in report.issues} == {"missing_evidence"}
    assert all(issue.agent_to_rerun is None for issue in report.issues)
    details = [issue.detail for issue in report.issues]
    for gap in (PRICES_GAP, MACRO_GAP, COMPANY_GAP, NEWS_GAP, NO_PRICES, NO_OPTIONS):
        assert gap in details
    assert any("planning assumption of 15% volatility" in detail for detail in details)


def test_run_saves_engine_evidence_and_one_audit_row_per_step():
    runs, store = make_runs()

    state = runs.start(GOAL)

    records = store.list_evidence(state.run_id)
    assert [record.source_id for record in records] == PLAN_EVIDENCE_IDS
    for record in records:
        assert (record.agent, record.run_id, record.url) == ("risk", state.run_id, None)
        assert (record.source_name, record.publisher) == (MC_SOURCE, ENGINE_PUBLISHER)
        assert "8.0% return, 3.0% inflation, 15.0% volatility a year" in record.claim
    assert f"{state.monte_carlo_result.p_goal_real:.1%}" in records[0].claim
    assert audit_nodes(store, state.run_id) == FIRST_PASS
    research = store.list_audit_entries(state.run_id)[1]
    assert [call.name for call in research.tool_calls] == [
        "agents.market",
        "agents.fundamental",
        "agents.news",
    ]


def test_goal_is_kept_in_the_consent_store():
    runs, store = make_runs()

    state = runs.start(GOAL)

    assert store.load_goal(state.run_id) == GOAL


def test_left_out_inputs_are_listed_in_the_profile():
    runs, _ = make_runs()
    goal = Goal(
        goal_type="emergency_fund",
        target_amount=400_000,
        years=10,
        current_savings=20_000,
        risk_comfort="cautious",
    )

    state = runs.start(goal)

    assert state.investor_profile.missing_fields == ["monthly_saving"]
    assert state.investor_profile.risk_band == "cautious"


def test_runs_are_kept_apart():
    runs, _ = make_runs()
    other = GOAL.model_copy(update={"target_amount": 2_000_000})

    first, second = runs.start(GOAL), runs.start(other)

    assert first.run_id != second.run_id
    assert runs.get(first.run_id).goal == GOAL
    assert runs.get(second.run_id).goal == other
    assert first.monte_carlo_result != second.monte_carlo_result


# --- the human review ----------------------------------------------------------------------


def test_approve_finishes_the_run():
    runs, store = make_runs()
    run_id = runs.start(GOAL).run_id

    state = runs.decide(run_id, DecisionRequest(decision="approve", note="Looks right."))

    assert state.stage == "completed"
    assert state.approval.decision == "approve"
    assert state.approval.note == "Looks right."
    assert state.approval.decided_at is not None
    assert audit_nodes(store, run_id) == [*FIRST_PASS, "human_review", "report"]
    assert runs.get(run_id) == state


def test_changes_ends_the_run_without_a_report():
    runs, store = make_runs()
    run_id = runs.start(GOAL).run_id

    state = runs.decide(run_id, DecisionRequest(decision="changes", note="Ten years, not 20."))

    assert state.stage == "changes_requested"
    assert state.approval.decision == "changes"
    assert audit_nodes(store, run_id) == [*FIRST_PASS, "human_review"]
    with pytest.raises(RunConflictError):
        runs.report(run_id)


def test_a_run_takes_one_decision_only():
    runs, _ = make_runs()
    run_id = runs.start(GOAL).run_id
    approved = runs.decide(run_id, DecisionRequest(decision="approve"))

    with pytest.raises(RunConflictError):
        runs.decide(run_id, DecisionRequest(decision="changes"))

    assert runs.get(run_id) == approved


def test_report_is_ready_after_approval_with_every_figure_and_its_evidence():
    runs, _ = make_runs()
    run_id = runs.start(GOAL).run_id
    with pytest.raises(RunConflictError):
        runs.report(run_id)
    state = runs.decide(run_id, DecisionRequest(decision="approve"))

    report = runs.report(run_id)

    assert report.run_id == run_id
    assert report.goal == GOAL
    assert report.approval == state.approval
    assert report.monte_carlo_result == state.monte_carlo_result
    assert report.assumptions.model_dump() == {
        "annual_rate": 0.08,
        "inflation": 0.03,
        "volatility": 0.15,
    }
    assert report.risk_metrics is None
    assert report.strategy_candidates is None
    assert report.validation_report == state.validation_report
    assert report.coverage_gaps == [PRICES_GAP, MACRO_GAP, COMPANY_GAP]
    assert [record.source_id for record in report.evidence] == PLAN_EVIDENCE_IDS
    assert (
        report.disclaimer == DISCLAIMER == "Decision support only. Not regulated financial advice."
    )
    assert report.generated_at.tzinfo is not None


def test_unknown_run_is_not_found_everywhere():
    runs, _ = make_runs()

    for call in (
        lambda: runs.get("no-such-run"),
        lambda: runs.decide("no-such-run", DecisionRequest(decision="approve")),
        lambda: runs.evidence("no-such-run"),
        lambda: runs.report("no-such-run"),
    ):
        with pytest.raises(RunNotFoundError):
            call()


def test_another_instance_on_the_same_checkpointer_reads_and_resumes_the_run():
    store = MemoryStore(GoalCipher(os.urandom(32)))
    saver = InMemorySaver(serde=make_serde(os.urandom(32)))
    first, _ = make_runs(store=store, saver=saver)
    second, _ = make_runs(store=store, saver=saver)
    run_id = first.start(GOAL).run_id

    assert second.get(run_id).stage == "awaiting_approval"
    assert second.decide(run_id, DecisionRequest(decision="approve")).stage == "completed"
    assert first.get(run_id).stage == "completed"


# --- with market data ----------------------------------------------------------------------


def test_usable_prices_give_risk_metrics_with_their_evidence():
    runs, store = make_runs(priced_agents(DAY))

    state = runs.start(GOAL)

    assert state.stage == "awaiting_approval"
    assert state.data_quality_report.passed is True
    assert state.risk_metrics is not None
    assert state.risk_metrics.volatility_model is not None
    ids = [record.source_id for record in store.list_evidence(state.run_id)]
    assert set(RISK_EVIDENCE_IDS) <= set(ids)
    assert ids[-3:] == PLAN_EVIDENCE_IDS
    risk_row = store.list_audit_entries(state.run_id)[3]
    assert [call.name for call in risk_row.tool_calls] == ["engine.fit_garch", "engine.simulate"]
    details = [issue.detail for issue in state.validation_report.issues]
    assert not any("Risk metrics" in detail or "Risk figures" in detail for detail in details)
    assert NO_OPTIONS in details  # an index alone gives the portfolio agent nothing to hold
    assert state.validation_report.revision_requested is False


def test_stale_prices_fail_the_gate_and_the_critic_names_them():
    runs, _ = make_runs(priced_agents(DAY - timedelta(days=30)))

    state = runs.start(GOAL)

    assert state.data_quality_report.passed is False
    assert state.data_quality_report.stale_series == ["FADGI, last 2026-11-11"]
    assert state.risk_metrics is None
    assert (
        ValidationIssue(type="stale_data", detail="Stale series: FADGI, last 2026-11-11.")
        in state.validation_report.issues
    )


# --- the critic's one revision ------------------------------------------------------------


def counting_critic(asks: int) -> tuple[list[int], Callable[[RunState], ValidationReport]]:
    calls: list[int] = []

    def critic(state: RunState) -> ValidationReport:
        calls.append(state.revision_count)
        ask = len(calls) <= asks
        issue = ValidationIssue(type="other", detail="Check again.", agent_to_rerun="market")
        return ValidationReport(
            passed=not ask, issues=[issue] if ask else [], revision_requested=ask
        )

    return calls, critic


def test_critic_gets_one_revision_then_the_review():
    calls, critic = counting_critic(asks=1)
    runs, store = make_runs(Agents(critic=critic))

    state = runs.start(GOAL)

    assert calls == [0, 1]
    assert state.stage == "awaiting_approval"
    assert state.revision_count == 1
    assert state.validation_report.passed is True
    assert audit_nodes(store, state.run_id) == [*FIRST_PASS, *FIRST_PASS[1:]]


def test_a_critic_that_keeps_asking_still_reaches_the_review():
    calls, critic = counting_critic(asks=99)
    runs, _ = make_runs(Agents(critic=critic))

    state = runs.start(GOAL)

    assert calls == [0, 1]
    assert state.stage == "awaiting_approval"
    assert state.revision_count == 1
    assert state.validation_report.revision_requested is True  # asked, and was not given one


# --- failures -----------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("agent", "node", "step"),
    [
        ("profiling", "profiling", "investor profiling"),
        ("market", "research", "research"),
        ("news", "research", "research"),
        ("quality", "quality_gate", "quality gate"),
        ("risk", "risk", "risk analysis"),
        ("portfolio", "portfolio", "portfolio strategy"),
        ("critic", "critic", "validation and critique"),
    ],
)
def test_a_failing_agent_stops_the_run_with_a_plain_error(agent, node, step, caplog):
    def fail(state: RunState):
        raise RuntimeError("internal detail 42")

    agents = priced_agents(DAY) if agent == "risk" else Agents()  # risk runs only on good data
    runs, store = make_runs(replace(agents, **{agent: fail}))

    with caplog.at_level(logging.ERROR, logger="nexora.orchestrator.graph"):
        state = runs.start(GOAL)

    assert state.stage == "failed"
    assert state.error == (
        f"The {step} step failed, so the analysis stopped. Start a new analysis from Setup."
    )
    assert "internal detail 42" not in state.error
    assert "internal detail 42" in caplog.text  # the details go to the server log only
    assert audit_nodes(store, state.run_id)[-1] == node
    assert state.validation_report is None
    with pytest.raises(RunConflictError):
        runs.decide(state.run_id, DecisionRequest(decision="approve"))


# --- checkpoint encryption ----------------------------------------------------------------


def stored_bytes(saver: InMemorySaver) -> bytes:
    return (repr(saver.storage) + repr(dict(saver.writes)) + repr(dict(saver.blobs))).encode()


def test_checkpoints_hold_no_goal_inputs_in_plain_text():
    goal = GOAL.model_copy(update={"goal_type": "education", "exclusions": ["tobacco"]})
    encrypted = InMemorySaver(serde=make_serde(os.urandom(32)))
    plain = InMemorySaver()  # control: the same run without encryption shows the values
    for saver in (encrypted, plain):
        runs, _ = make_runs(saver=saver)
        runs.decide(runs.start(goal).run_id, DecisionRequest(decision="approve", note="Fine."))

    for value in (b"tobacco", b"education", b"Fine."):
        assert value in stored_bytes(plain)
        assert value not in stored_bytes(encrypted)


def test_reading_checkpoints_back_logs_no_unregistered_types(caplog, monkeypatch):
    # LangGraph warns once per type per process, so start from a clean list of warned types.
    monkeypatch.setattr(jsonplus, "_warned_unregistered_types", set())
    runs, _ = make_runs(priced_agents(DAY))

    with caplog.at_level(logging.WARNING):
        run_id = runs.start(GOAL).run_id
        runs.decide(run_id, DecisionRequest(decision="approve"))
        runs.report(run_id)

    assert "unregistered type" not in caplog.text


def test_a_checkpoint_reads_back_only_with_its_own_key():
    state = RunState(run_id="run-1", goal=GOAL)
    key = os.urandom(32)
    typed = make_serde(key).dumps_typed(state)

    assert make_serde(key).loads_typed(typed) == state
    with pytest.raises(CheckpointDecryptionError):
        make_serde(os.urandom(32)).loads_typed(typed)


def test_cipher_refuses_other_ciphers_changed_bytes_and_short_keys():
    cipher = AesGcmCipher(os.urandom(32))
    name, data = cipher.encrypt(b"goal")
    changed = data[:-1] + bytes([data[-1] ^ 1])

    assert cipher.decrypt(name, data) == b"goal"
    with pytest.raises(CheckpointDecryptionError):
        cipher.decrypt("fernet", data)
    with pytest.raises(CheckpointDecryptionError):
        cipher.decrypt(name, changed)
    with pytest.raises(CheckpointDecryptionError):
        cipher.decrypt(name, b"short")
    with pytest.raises(EncryptionKeyError):
        AesGcmCipher(b"too short")


def test_only_nexora_schema_classes_may_be_read_from_a_checkpoint():
    types = schema_types()

    for expected in (
        ("nexora.schemas.goal", "Goal"),
        ("nexora.schemas.run", "RunState"),
        ("nexora.schemas.run", "Approval"),
        ("nexora.schemas.research", "SentimentEvidence"),
        ("nexora.schemas.quant", "MonteCarloResult"),
        ("nexora.schemas.quant", "ValidationReport"),
    ):
        assert expected in types
    assert all(module.startswith("nexora.schemas.") for module, _ in types)


def test_checkpoint_key_is_derived_from_the_goal_key():
    text = base64.urlsafe_b64encode(os.urandom(32)).decode()

    key = checkpoint_key(Settings(goal_encryption_key=text))

    assert key == derive_key(decode_key(text))
    assert key != decode_key(text)  # never the consent store's key itself
    assert len(key) == 32


def test_memory_mode_without_a_key_uses_a_fresh_key():
    first, second = checkpoint_key(Settings()), checkpoint_key(Settings())

    assert len(first) == len(second) == 32
    assert first != second
    assert isinstance(make_checkpointer(Settings()), InMemorySaver)


def test_postgres_without_a_key_is_refused_before_connecting():
    settings = Settings(database_url="postgresql://nobody@127.0.0.1:1/none")

    with pytest.raises(EncryptionKeyError):
        make_checkpointer(settings)


# --- Postgres only --------------------------------------------------------------------------


@needs_postgres
def test_postgres_checkpoints_resume_on_another_instance_and_hold_no_plain_goal():
    from nexora.store.db import open_pool
    from nexora.store.tables import TABLES, create_tables

    key = base64.urlsafe_b64encode(os.urandom(32)).decode()
    settings = Settings(database_url=TEST_DATABASE_URL, goal_encryption_key=key)
    pool = open_pool(TEST_DATABASE_URL)
    with pool.connection() as conn:
        create_tables(conn)
    store = PostgresStore(pool, GoalCipher(os.urandom(32)))
    goal = GOAL.model_copy(update={"goal_type": "education", "exclusions": ["tobacco"]})
    try:
        first = Runs(
            build_graph(store=store, checkpointer=make_checkpointer(settings, pool)),
            store,
            new_id=lambda: f"test-{uuid.uuid4()}",
        )
        run_id = first.start(goal).run_id
        second = Runs(
            build_graph(store=store, checkpointer=make_checkpointer(settings, pool)), store
        )

        assert second.get(run_id).stage == "awaiting_approval"
        decided = second.decide(run_id, DecisionRequest(decision="approve", note="Fine."))
        assert decided.stage == "completed"
        assert second.report(run_id).goal == goal

        with pool.connection() as conn:
            rows = [
                *conn.execute(
                    "SELECT checkpoint::text AS a, metadata::text AS b FROM checkpoints "
                    "WHERE thread_id = %s",
                    (run_id,),
                ).fetchall(),
                *conn.execute(
                    "SELECT blob AS a, type AS b FROM checkpoint_blobs WHERE thread_id = %s",
                    (run_id,),
                ).fetchall(),
                *conn.execute(
                    "SELECT blob AS a, type AS b FROM checkpoint_writes WHERE thread_id = %s",
                    (run_id,),
                ).fetchall(),
            ]
        assert rows
        stored = b"".join(
            value if isinstance(value, bytes) else str(value).encode()
            for row in rows
            for value in row.values()
        )
        for value in (b"tobacco", b"education", b"Fine."):
            assert value not in stored
    finally:
        with pool.connection() as conn:
            for table in ("checkpoint_writes", "checkpoint_blobs", "checkpoints"):
                conn.execute(f"DELETE FROM {table} WHERE thread_id LIKE 'test-%'")
            for table in TABLES:
                conn.execute(f"DELETE FROM {table} WHERE run_id LIKE 'test-%'")
        pool.close()
