"""The run routes: POST /runs, GET /runs/{id}, the decision, the report and the evidence.

Part A: Advait. Each test gets its own runs service on the in-memory store and an encrypted
in-memory checkpointer. The graph itself is tested in test_orchestrator.py.
"""

from __future__ import annotations

import os

import pytest
from fastapi.testclient import TestClient
from langgraph.checkpoint.memory import InMemorySaver

import main
from main import NOT_FOUND, UNAVAILABLE, app
from nexora.orchestrator import DISCLAIMER, Runs, build_graph
from nexora.orchestrator.checkpoint import make_serde
from nexora.store import EncryptionKeyError, GoalCipher, MemoryStore

client = TestClient(app)

GOAL = {
    "goal_type": "retirement",
    "target_amount": 1_000_000,
    "years": 20,
    "current_savings": 50_000,
    "monthly_saving": 2_500,
    "risk_comfort": "balanced",
    "exclusions": [],
}
RUN_ROUTES = {
    ("POST", "/api/v1/runs"),
    ("GET", "/api/v1/runs/{run_id}"),
    ("POST", "/api/v1/runs/{run_id}/decision"),
    ("GET", "/api/v1/runs/{run_id}/report"),
    ("GET", "/api/v1/runs/{run_id}/evidence"),
}


@pytest.fixture(autouse=True)
def runs(monkeypatch):
    store = MemoryStore(GoalCipher(os.urandom(32)))
    saver = InMemorySaver(serde=make_serde(os.urandom(32)))
    service = Runs(build_graph(store=store, checkpointer=saver), store)
    monkeypatch.setattr(main, "get_runs", lambda: service)
    return service


def start() -> str:
    response = client.post("/api/v1/runs", json=GOAL)
    assert response.status_code == 201
    return response.json()["run_id"]


def test_start_returns_the_run_id_of_a_run_waiting_for_review():
    response = client.post("/api/v1/runs", json=GOAL)

    assert response.status_code == 201
    assert list(response.json()) == ["run_id"]
    run = client.get(f"/api/v1/runs/{response.json()['run_id']}")
    assert run.status_code == 200
    body = run.json()
    assert body["stage"] == "awaiting_approval"
    assert body["goal"] == GOAL
    assert body["revision_count"] == 0
    assert body["error"] is None
    assert body["monte_carlo_result"]["p_goal_real"] == pytest.approx(0.3603, abs=0.0005)
    preview = client.post("/api/v1/plan/preview", json=GOAL).json()
    assert body["monte_carlo_result"]["p_goal_real"] == preview["p_goal_real"]


@pytest.mark.parametrize(
    "goal",
    [
        {key: value for key, value in GOAL.items() if key != "target_amount"},
        {**GOAL, "target_amount": -1},
        {**GOAL, "years": 0},
        {**GOAL, "risk_comfort": "reckless"},
        {**GOAL, "account_number": "123"},
    ],
)
def test_start_rejects_a_bad_goal(goal):
    assert client.post("/api/v1/runs", json=goal).status_code == 422


def test_unknown_run_is_404_on_every_route():
    for method, path, body in (
        ("GET", "/api/v1/runs/no-such-run", None),
        ("POST", "/api/v1/runs/no-such-run/decision", {"decision": "approve"}),
        ("GET", "/api/v1/runs/no-such-run/report", None),
        ("GET", "/api/v1/runs/no-such-run/evidence", None),
    ):
        response = client.request(method, path, json=body)
        assert response.status_code == 404, path
        assert response.json() == {"detail": NOT_FOUND}


def test_run_id_longer_than_100_characters_is_rejected():
    assert client.get(f"/api/v1/runs/{'x' * 101}").status_code == 422


def test_approve_completes_the_run_and_a_second_decision_conflicts():
    run_id = start()

    approved = client.post(
        f"/api/v1/runs/{run_id}/decision", json={"decision": "approve", "note": "Looks right."}
    )
    again = client.post(f"/api/v1/runs/{run_id}/decision", json={"decision": "changes"})

    assert approved.status_code == 200
    body = approved.json()
    assert body["stage"] == "completed"
    assert body["approval"]["decision"] == "approve"
    assert body["approval"]["note"] == "Looks right."
    assert body["approval"]["decided_at"] is not None
    assert again.status_code == 409
    assert again.json() == {"detail": "This run is not waiting for a decision."}


def test_changes_ends_the_run_and_has_no_report():
    run_id = start()

    response = client.post(f"/api/v1/runs/{run_id}/decision", json={"decision": "changes"})

    assert response.status_code == 200
    assert response.json()["stage"] == "changes_requested"
    assert response.json()["approval"]["note"] == ""
    assert client.get(f"/api/v1/runs/{run_id}/report").status_code == 409


@pytest.mark.parametrize(
    "body",
    [
        {},
        {"decision": "maybe"},
        {"decision": "approve", "note": "x" * 2001},
        {"decision": "approve", "decided_at": "2026-12-13T09:00:00Z"},
    ],
)
def test_decision_rejects_a_bad_body(body):
    run_id = start()

    assert client.post(f"/api/v1/runs/{run_id}/decision", json=body).status_code == 422
    assert client.get(f"/api/v1/runs/{run_id}").json()["stage"] == "awaiting_approval"


def test_report_waits_for_approval_then_carries_the_figures_evidence_and_disclaimer():
    run_id = start()
    early = client.get(f"/api/v1/runs/{run_id}/report")
    run = client.post(f"/api/v1/runs/{run_id}/decision", json={"decision": "approve"}).json()

    report = client.get(f"/api/v1/runs/{run_id}/report")

    assert early.status_code == 409
    assert early.json() == {"detail": "The report is ready once the plan has been approved."}
    assert report.status_code == 200
    body = report.json()
    assert body["run_id"] == run_id
    assert body["goal"] == GOAL
    assert body["approval"] == run["approval"]
    assert body["monte_carlo_result"] == run["monte_carlo_result"]
    assert body["assumptions"] == {"annual_rate": 0.08, "inflation": 0.03, "volatility": 0.15}
    assert body["risk_metrics"] is None
    assert body["strategy_candidates"] is None
    assert len(body["coverage_gaps"]) == 3
    assert [record["source_id"] for record in body["evidence"]] == [
        "run:p_goal_real",
        "run:p_goal_nominal",
        "run:median_real",
    ]
    assert (
        body["disclaimer"] == DISCLAIMER == "Decision support only. Not regulated financial advice."
    )


def test_evidence_lists_every_record_with_its_run_and_agent():
    run_id = start()

    response = client.get(f"/api/v1/runs/{run_id}/evidence")

    assert response.status_code == 200
    records = response.json()
    assert [record["source_id"] for record in records] == [
        "run:p_goal_real",
        "run:p_goal_nominal",
        "run:median_real",
    ]
    for record in records:
        assert record["run_id"] == run_id
        assert record["agent"] == "risk"
        assert record["retrieved_at"].endswith("Z") or record["retrieved_at"].endswith("+00:00")


def test_run_service_that_cannot_start_answers_503_without_details(monkeypatch):
    def broken():
        raise EncryptionKeyError("GOAL_ENCRYPTION_KEY secret-detail")

    monkeypatch.setattr(main, "get_runs", broken)

    for method, path, body in (
        ("POST", "/api/v1/runs", GOAL),
        ("GET", "/api/v1/runs/any", None),
        ("POST", "/api/v1/runs/any/decision", {"decision": "approve"}),
        ("GET", "/api/v1/runs/any/report", None),
        ("GET", "/api/v1/runs/any/evidence", None),
    ):
        response = client.request(method, path, json=body)
        assert response.status_code == 503, path
        assert response.json() == {"detail": UNAVAILABLE}


def test_run_that_crashes_while_starting_answers_503(monkeypatch, runs):
    def crash(goal):
        raise RuntimeError("database went away secret-detail")

    monkeypatch.setattr(runs, "start", crash)

    response = client.post("/api/v1/runs", json=GOAL)

    assert response.status_code == 503
    assert response.json() == {"detail": UNAVAILABLE}


def test_the_run_routes_are_in_the_openapi_document_and_nothing_trades():
    schema = client.get("/api/v1/openapi.json").json()
    routes = {(method.upper(), path) for path, item in schema["paths"].items() for method in item}

    assert RUN_ROUTES <= routes
    for _, path in routes:
        for word in ("order", "trade", "buy", "sell", "execute", "broker"):
            assert word not in path.lower()
