"""POST /api/v1/plan/preview. Part A: Advait. The engine figures themselves are tested by
test_engine_tvm.py and test_engine_monte_carlo.py (Part C); this checks the route."""

from __future__ import annotations

from datetime import UTC, datetime

import httpx
import pytest
from fastapi.testclient import TestClient

from main import app
from nexora.data import worldbank
from nexora.plan import preview_plan
from nexora.schemas import Goal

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


def test_base_case_uses_the_published_uae_figures():
    body = client.post("/api/v1/plan/preview", json=BASE_CASE).json()

    # From the saved World Bank answers: share index 2016 to 2025, and 2025 inflation.
    assert body["assumptions"] == {
        "annual_rate": 0.0418,
        "inflation": 0.0125,
        "volatility": 0.1609,
    }
    assert round(body["future_value"]) == 1_050_909
    assert round(body["real_value"]) == 819_718
    assert round(body["required_monthly_saving"]) == 3_118
    assert body["p_goal_real"] == pytest.approx(0.2483, abs=0.0005)
    assert body["p_goal_nominal"] == pytest.approx(0.4333, abs=0.0005)
    sources = {r["source_id"]: r for r in body["evidence"] if ":assumption:" in r["source_id"]}
    assert "2016 to 2025" in sources["preview:assumption:return"]["claim"]
    assert sources["preview:assumption:return"]["url"] == worldbank.INDEX_PAGE
    assert "1.25%" in sources["preview:assumption:inflation"]["claim"]


def test_without_the_world_bank_the_defaults_are_used_and_labelled(monkeypatch):
    # The platform defaults, which also reproduce the base case of section 6.1.
    monkeypatch.setattr(
        worldbank, "transport", httpx.MockTransport(lambda request: httpx.Response(503))
    )
    response = client.post("/api/v1/plan/preview", json=BASE_CASE)

    assert response.status_code == 200
    body = response.json()
    assert body["goal"] == BASE_CASE
    assert body["assumptions"] == {"annual_rate": 0.08, "inflation": 0.03, "volatility": 0.15}
    assert round(body["future_value"]) == 1_718_891
    assert round(body["real_value"]) == 951_708
    assert round(body["required_monthly_saving"]) == 2_648
    assert body["p_goal_real"] == pytest.approx(0.3603, abs=0.0005)
    assert body["p_goal_nominal"] == pytest.approx(0.8183, abs=0.0005)
    claims = [r["claim"] for r in body["evidence"] if ":assumption:" in r["source_id"]]
    assert len(claims) == 2 and all("platform default" in claim for claim in claims)


def test_other_goals_get_their_own_figures_and_echo():
    goal = {**BASE_CASE, "target_amount": 500_000, "years": 15, "monthly_saving": 1_500}

    body = client.post("/api/v1/plan/preview", json=goal).json()

    assert body["goal"] == goal
    assert round(body["future_value"]) != 1_718_891
    assert body["required_monthly_saving"] > 0
    assert 0 <= body["p_goal_real"] <= 1


def test_same_goal_gives_the_same_figures():
    first = client.post("/api/v1/plan/preview", json=BASE_CASE).json()
    second = client.post("/api/v1/plan/preview", json=BASE_CASE).json()

    for field in ("future_value", "real_value", "required_monthly_saving", "p_goal_real"):
        assert first[field] == second[field]


def test_every_figure_has_an_engine_evidence_record():
    at = datetime(2026, 12, 13, 9, 30, tzinfo=UTC)
    preview = preview_plan(Goal.model_validate(BASE_CASE), now=at)

    ids = {record.source_id for record in preview.evidence}
    assert ids == {
        "preview:future_value",
        "preview:real_value",
        "preview:required_monthly_saving",
        "preview:p_goal_real",
        "preview:p_goal_nominal",
        "preview:median_real",
        "preview:mean_real",
        "preview:percentiles_by_year",
        "preview:assumption:return",
        "preview:assumption:inflation",
    }
    assert preview.computed_at == at
    for record in preview.evidence:
        if ":assumption:" in record.source_id:
            continue  # published data, checked above
        assert record.url is None
        assert record.retrieved_at == at
    future = next(r for r in preview.evidence if r.source_id == "preview:future_value")
    assert future.claim == "Nominal value after 20 years: AED 1,050,909"


def test_savings_already_enough_needs_no_monthly_saving():
    goal = {**BASE_CASE, "target_amount": 10_000, "current_savings": 50_000, "monthly_saving": 0}

    body = client.post("/api/v1/plan/preview", json=goal).json()

    assert body["required_monthly_saving"] == 0
    assert body["p_goal_real"] > 0.9


def test_goal_type_is_echoed_and_does_not_change_the_figures():
    retirement = client.post("/api/v1/plan/preview", json=BASE_CASE).json()
    fund = client.post(
        "/api/v1/plan/preview", json={**BASE_CASE, "goal_type": "emergency_fund"}
    ).json()

    assert fund["goal"]["goal_type"] == "emergency_fund"
    for field in ("future_value", "real_value", "required_monthly_saving", "p_goal_real"):
        assert fund[field] == retirement[field]


def test_missing_goal_type_is_a_422():
    goal = {key: value for key, value in BASE_CASE.items() if key != "goal_type"}

    response = client.post("/api/v1/plan/preview", json=goal)

    assert response.status_code == 422
    assert response.json()["detail"][0]["loc"] == ["body", "goal_type"]


def test_risk_comfort_does_not_change_the_assumptions():
    body = client.post("/api/v1/plan/preview", json={**BASE_CASE, "risk_comfort": "bold"}).json()

    assert body["assumptions"] == {"annual_rate": 0.0418, "inflation": 0.0125, "volatility": 0.1609}


@pytest.mark.parametrize(
    "change, field",
    [
        ({"target_amount": 0}, "target_amount"),
        ({"years": 0}, "years"),
        ({"years": 51}, "years"),
        ({"current_savings": -1}, "current_savings"),
        ({"risk_comfort": "reckless"}, "risk_comfort"),
        ({"goal_type": "holiday"}, "goal_type"),
        ({"unknown_field": 1}, "unknown_field"),
    ],
)
def test_invalid_goals_get_fastapi_422_naming_the_field(change, field):
    response = client.post("/api/v1/plan/preview", json={**BASE_CASE, **change})

    assert response.status_code == 422
    assert any(problem["loc"][-1] == field for problem in response.json()["detail"])


def test_preview_returns_the_full_simulation():
    body = client.post("/api/v1/plan/preview", json=BASE_CASE).json()
    simulation = body["monte_carlo"]
    # The same seeded simulation as the two probabilities, so they agree exactly.
    assert simulation["p_goal_real"] == body["p_goal_real"]
    assert simulation["p_goal_nominal"] == body["p_goal_nominal"]
    years = [row["year"] for row in simulation["percentiles_by_year"]]
    assert years == list(range(BASE_CASE["years"] + 1))
    last = simulation["percentiles_by_year"][-1]
    assert last["p10"] <= last["p25"] <= last["p50"] <= last["p75"] <= last["p90"]
    assert simulation["median_real"] == last["p50"]
    assert simulation["mean_real"] > 0
