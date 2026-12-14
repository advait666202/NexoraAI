"""The run routes: POST /runs, GET /runs/{id}, POST /runs/{id}/decision, GET /runs/{id}/report
and GET /runs/{id}/evidence. Part A. The graph itself is tested in test_orchestrator.py."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from main import app
from nexora.config import get_settings
from nexora.orchestrator import get_graph
from nexora.store import get_store

client = TestClient(app)

BASE_CASE = {
    "goal_type": "retirement",
    "target_amount": 1_000_000,
    "years": 20,
    "current_savings": 50_000,
    "monthly_saving": 2_500,
    "risk_comfort": "balanced",
    "exclusions": [],
}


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


def _start() -> str:
    response = client.post("/api/v1/runs", json=BASE_CASE)
    assert response.status_code == 201
    body = response.json()
    assert set(body) == {"run_id"}
    return body["run_id"]


def test_full_flow():
    run_id = _start()

    state = client.get(f"/api/v1/runs/{run_id}")
    assert state.status_code == 200
    body = state.json()
    assert body["run_id"] == run_id
    assert body["stage"] == "awaiting_approval"
    assert body["goal"] == BASE_CASE
    assert body["validation_report"]["passed"] is True
    assert body["approval"] is None

    early = client.get(f"/api/v1/runs/{run_id}/report")
    assert early.status_code == 409

    decided = client.post(
        f"/api/v1/runs/{run_id}/decision", json={"decision": "approve", "note": ""}
    )
    assert decided.status_code == 200
    assert decided.json()["stage"] == "completed"
    assert decided.json()["approval"]["decided_at"] is not None

    report = client.get(f"/api/v1/runs/{run_id}/report")
    assert report.status_code == 200
    assert report.json()["approval"]["decision"] == "approve"

    evidence = client.get(f"/api/v1/runs/{run_id}/evidence")
    assert evidence.status_code == 200
    ids = [record["source_id"] for record in evidence.json()]
    assert "market:synthetic-series" in ids
    assert len(ids) == len(set(ids))


def test_changes_once_then_409():
    run_id = _start()
    first = client.post(
        f"/api/v1/runs/{run_id}/decision", json={"decision": "changes", "note": "Again"}
    )
    assert first.status_code == 200
    assert first.json()["revision_count"] == 1
    assert first.json()["stage"] == "awaiting_approval"
    second = client.post(f"/api/v1/runs/{run_id}/decision", json={"decision": "changes"})
    assert second.status_code == 409
    assert "revision" in second.json()["detail"]


def test_decision_after_completion_is_409():
    run_id = _start()
    client.post(f"/api/v1/runs/{run_id}/decision", json={"decision": "approve"})
    again = client.post(f"/api/v1/runs/{run_id}/decision", json={"decision": "approve"})
    assert again.status_code == 409


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("get", "/api/v1/runs/missing"),
        ("get", "/api/v1/runs/missing/report"),
        ("get", "/api/v1/runs/missing/evidence"),
        ("post", "/api/v1/runs/missing/decision"),
    ],
)
def test_unknown_run_is_404(method, path):
    kwargs = {"json": {"decision": "approve"}} if method == "post" else {}
    response = getattr(client, method)(path, **kwargs)
    assert response.status_code == 404
    assert "missing" in response.json()["detail"]


def test_invalid_goal_is_422():
    response = client.post("/api/v1/runs", json={**BASE_CASE, "years": 0})
    assert response.status_code == 422


def test_invalid_decision_is_422():
    run_id = _start()
    response = client.post(f"/api/v1/runs/{run_id}/decision", json={"decision": "maybe"})
    assert response.status_code == 422


def test_a_failed_run_is_still_created(monkeypatch):
    # An agent that returns nothing (one not built yet) fails the run, and the run says why.
    from nexora.agents import critic

    monkeypatch.setenv("USE_STUBS", "0")
    _reset()
    monkeypatch.setattr(critic, "run_critic", lambda state: None)
    run_id = _start()
    body = client.get(f"/api/v1/runs/{run_id}").json()
    assert body["stage"] == "failed"
    assert "not built yet" in body["error"]
