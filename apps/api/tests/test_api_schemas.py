"""Shared schemas (section 6): contracts every lane depends on. Part A: Advait."""

import importlib
import typing
from datetime import UTC, date, datetime

import pytest
from pydantic import ValidationError

import nexora.schemas as schemas
from nexora.schemas import (
    Approval,
    DataQualityReport,
    Evidence,
    FundamentalAnalysis,
    Goal,
    InvestorProfile,
    IssuerFacts,
    MarketResearch,
    MonteCarloResult,
    PriceSeries,
    RiskMetrics,
    RunState,
    SavingOption,
    SentimentEvidence,
    StrategyCandidates,
    StrategyOption,
    ValidationIssue,
    ValidationReport,
    YearPercentiles,
)

NOW = datetime(2026, 12, 12, 8, 0, tzinfo=UTC)

# Base case from section 6.1.
BASE_GOAL = {
    "goal_type": "retirement",
    "target_amount": 1_000_000,
    "years": 20,
    "current_savings": 50_000,
    "monthly_saving": 2_500,
    "risk_comfort": "balanced",
}


def _evidence(source_id: str) -> Evidence:
    return Evidence(
        source_id=source_id,
        claim="ADNOCDIST closed at AED 4.12 on 2026-12-11",
        source_name="Real-time market data",
        publisher="Abu Dhabi Securities Exchange (ADX)",
        resource_id="00000000-0000-0000-0000-000000000000",
        url="https://bayanat.ae/en/Real-Time-Data",
        retrieved_at=NOW,
        data_date=date(2026, 12, 11),
    )


def _option(name: str, weights: dict[str, float]) -> StrategyOption:
    return StrategyOption(
        name=name,
        weights=weights,
        expected_return=0.08,
        volatility=0.15,
        p_goal_real=0.36,
        median_real_value=951_708,
    )


def _full_run_state() -> RunState:
    goal = Goal(**BASE_GOAL)
    percentiles = [YearPercentiles(year=20, p10=5e5, p25=7e5, p50=9e5, p75=1.2e6, p90=1.5e6)]
    return RunState(
        run_id="3f2c6a1e-0000-4000-8000-000000000001",
        stage="awaiting_approval",
        revision_count=1,
        approval=Approval(decision="approve", note="Looks right.", decided_at=NOW),
        goal=goal,
        investor_profile=InvestorProfile(
            goal=goal, risk_band="balanced", volatility_assumption=0.15
        ),
        market_research=MarketResearch(
            assets=[
                PriceSeries(
                    symbol="ADNOCDIST",
                    last_price=4.12,
                    data_date=date(2026, 12, 11),
                    daily_returns=[0.01, -0.005],
                )
            ],
            inflation_rate=0.03,
            risk_free_rate=0.04,
            evidence=[_evidence("ev-price"), _evidence("ev-shared")],
        ),
        fundamental_analysis=FundamentalAnalysis(
            issuers=[IssuerFacts(name="ADNOC Distribution", listing="ADX: ADNOCDIST")],
            coverage_gaps=["No financial statements on Bayanat."],
            evidence=[_evidence("ev-shared"), _evidence("ev-licence")],
        ),
        sentiment_evidence=SentimentEvidence(status="unavailable"),
        data_quality_report=DataQualityReport(passed=True),
        risk_metrics=RiskMetrics(
            annual_volatility=0.15,
            volatility_used=0.15,
            max_drawdown=0.35,
            cvar_95=0.04,
            p_goal_nominal=0.7,
            p_goal_real=0.36,
            percentiles=percentiles,
            fallback_note="Price history too short for GARCH; historical volatility used.",
        ),
        monte_carlo_result=MonteCarloResult(
            p_goal_nominal=0.7,
            p_goal_real=0.36,
            mean_real=1_000_000,
            median_real=951_708,
            percentiles_by_year=percentiles,
        ),
        strategy_candidates=StrategyCandidates(
            options=[_option("Balanced", {"ADNOCDIST": 0.6, "EMAAR": 0.4})],
            saving_options=[
                SavingOption(
                    name="Save AED 2,648 a month", monthly_saving=2_648, years=20, p_goal_real=0.5
                )
            ],
            benchmark=_option("Equal weight", {"ADNOCDIST": 0.5, "EMAAR": 0.5}),
        ),
        validation_report=ValidationReport(
            passed=False,
            issues=[
                ValidationIssue(type="stale_data", detail="Old prices.", agent_to_rerun="market")
            ],
            revision_requested=True,
        ),
    )


# --- the contract --------------------------------------------------------------

SECTION_6_MODELS = [
    "Goal",
    "InvestorProfile",
    "Evidence",
    "MarketResearch",
    "FundamentalAnalysis",
    "SentimentEvidence",
    "DataQualityReport",
    "RiskMetrics",
    "MonteCarloResult",
    "StrategyCandidates",
    "ValidationReport",
    "RunState",
]


@pytest.mark.parametrize("name", SECTION_6_MODELS)
def test_every_section_6_model_is_exported(name):
    assert name in schemas.__all__
    assert hasattr(schemas, name)


SIGNATURES = {
    "nexora.agents.profiling": "run_profiling",
    "nexora.agents.market": "run_market",
    "nexora.agents.fundamental": "run_fundamental",
    "nexora.agents.news": "run_news",
    "nexora.agents.risk": "run_risk",
    "nexora.agents.portfolio": "run_portfolio",
    "nexora.agents.critic": "run_critic",
    "nexora.data.quality": "check_quality",
    "nexora.engine.monte_carlo": "simulate",
}


@pytest.mark.parametrize("module_name", sorted(SIGNATURES))
def test_section_6_1_signatures_resolve_to_these_models(module_name):
    function = getattr(importlib.import_module(module_name), SIGNATURES[module_name])

    hints = typing.get_type_hints(function, localns=vars(schemas))

    assert issubclass(hints["return"], schemas.NexoraModel)


def test_full_run_state_round_trips_through_json():
    state = _full_run_state()

    assert RunState.model_validate_json(state.model_dump_json()) == state
    assert RunState.model_json_schema()["title"] == "RunState"


# --- Goal and profile -------------------------------------------------------------


def test_base_case_goal_is_valid_and_defaults_are_tracked():
    full = Goal(**BASE_GOAL)
    short = Goal(goal_type="education", target_amount=1_000_000, years=20, risk_comfort="bold")

    assert full.current_savings == 50_000
    assert (short.current_savings, short.monthly_saving, short.exclusions) == (0, 0, [])
    assert "monthly_saving" not in short.model_fields_set  # lets profiling fill missing_fields


@pytest.mark.parametrize(
    "change",
    [
        {"target_amount": 0},
        {"years": 0},
        {"years": 51},
        {"years": 2.5},
        {"monthly_saving": -1},
        {"risk_comfort": "aggressive"},
        {"goal_type": "holiday"},
        {"goal_type": None},
        {"currency": "USD"},  # unknown field
    ],
)
def test_goal_rejects_bad_input(change):
    with pytest.raises(ValidationError):
        Goal(**{**BASE_GOAL, **change})


def test_goal_type_is_required_and_kept_in_run_state():
    without = {key: value for key, value in BASE_GOAL.items() if key != "goal_type"}
    with pytest.raises(ValidationError):
        Goal(**without)

    state = RunState(run_id="run-1", goal=Goal(**{**BASE_GOAL, "goal_type": "emergency_fund"}))
    restored = RunState.model_validate_json(state.model_dump_json())

    assert restored.goal.goal_type == "emergency_fund"


def test_profile_currency_is_always_aed():
    profile = InvestorProfile(
        goal=Goal(**BASE_GOAL), risk_band="balanced", volatility_assumption=0.15
    )

    assert profile.currency == "AED"
    with pytest.raises(ValidationError):
        InvestorProfile(
            goal=Goal(**BASE_GOAL), risk_band="balanced", volatility_assumption=0.15, currency="USD"
        )


# --- Evidence and research ------------------------------------------------------------


def test_evidence_needs_a_timezone_and_resource_id_is_optional():
    record = _evidence("ev-1").model_dump()

    assert Evidence(**{**record, "resource_id": None}).resource_id is None
    with pytest.raises(ValidationError):
        Evidence(**{**record, "retrieved_at": datetime(2026, 12, 12, 8, 0)})


def test_daily_returns_hold_at_most_500_days():
    with pytest.raises(ValidationError):
        PriceSeries(
            symbol="X", last_price=1, data_date=date(2026, 12, 11), daily_returns=[0.0] * 501
        )


# --- quant ------------------------------------------------------------------------


@pytest.mark.parametrize(
    "weights",
    [{}, {"A": 0.5, "B": 0.4}, {"A": 1.2, "B": -0.2}],
    ids=["empty", "sum-below-one", "short-position"],
)
def test_weights_must_be_long_only_and_sum_to_one(weights):
    with pytest.raises(ValidationError):
        _option("Bad", weights)


def test_weights_allow_solver_rounding():
    assert _option("Rounded", {"A": 0.33333, "B": 0.33333, "C": 0.33334}).weights


# --- RunState -------------------------------------------------------------------------


def test_new_run_state_needs_only_an_id_and_a_goal():
    state = RunState(run_id="r1", goal=Goal(**BASE_GOAL))

    assert (state.stage, state.revision_count, state.approval) == ("queued", 0, None)
    assert state.all_evidence() == []


def test_revision_count_is_at_most_one():
    with pytest.raises(ValidationError):
        RunState(run_id="r1", goal=Goal(**BASE_GOAL), revision_count=2)


def test_all_evidence_lists_each_source_once():
    ids = [record.source_id for record in _full_run_state().all_evidence()]

    assert ids == ["ev-price", "ev-shared", "ev-licence"]
