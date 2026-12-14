"""Validation & Critic agent tests. No key, no network.

A real run passes with its known limits as notes. Changed figures, breached constraints,
uncited claims and failed data are caught; a revision is asked for only when rerunning risk
or portfolio can fix the problem, and only while the one revision is unused. The optional
model note never changes the verdict and is dropped when it holds a number.
"""

from __future__ import annotations

from datetime import UTC, datetime

import pytest

from nexora.agents import critic, portfolio
from nexora.config import get_settings
from nexora.orchestrator import get_graph, start_run
from nexora.schemas import (
    Evidence,
    Goal,
    RunState,
    SentimentEvidence,
    SentimentItem,
    StrategyOption,
)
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

_RUNS: dict[str, RunState] = {}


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


@pytest.fixture
def state() -> RunState:
    """A finished run's state, made once and copied for every test."""
    if "base" not in _RUNS:
        _RUNS["base"] = start_run(BASE_CASE)
    return _RUNS["base"].model_copy(deep=True)


def _types(report) -> list[str]:
    return [issue.type for issue in report.issues if issue.type != "other"]


def _no_model(*args, **kwargs):  # the language model must not be called
    raise AssertionError("the model was called")


# --- a real run ---------------------------------------------------------------------------


def test_a_real_run_passes_with_its_known_limits_as_notes(state):
    report = critic.run_critic(state)

    assert report.passed is True
    assert report.revision_requested is False
    assert _types(report) == []
    notes = [issue.detail for issue in report.issues]
    assert not any("synthetic" in note.lower() for note in notes)
    assert any("News sentiment was unavailable" in note for note in notes)
    assert all(note.startswith("Known limit: ") for note in notes)
    assert all(issue.agent_to_rerun is None for issue in report.issues)


def test_the_run_stores_the_critics_report(state):
    assert state.validation_report == critic.run_critic(state)


def test_without_a_key_the_model_is_not_called(state, monkeypatch):
    monkeypatch.setattr(critic.llm, "complete", _no_model)
    report = critic.run_critic(state)
    assert "critique" not in [issue.type for issue in report.issues]


# --- maths --------------------------------------------------------------------------------


def test_a_changed_plan_simulation_asks_risk_to_run_again(state):
    changed = state.monte_carlo_result.model_copy(update={"p_goal_real": 0.99})
    report = critic.run_critic(state.model_copy(update={"monte_carlo_result": changed}))

    assert report.passed is False
    assert report.revision_requested is True
    [issue] = [issue for issue in report.issues if issue.type == "maths_mismatch"]
    assert issue.agent_to_rerun == "risk"


def test_after_the_one_revision_a_mismatch_fails_without_another(state):
    changed = state.monte_carlo_result.model_copy(update={"p_goal_real": 0.99})
    report = critic.run_critic(
        state.model_copy(update={"monte_carlo_result": changed, "revision_count": 1})
    )

    assert report.passed is False
    assert report.revision_requested is False
    assert all(issue.agent_to_rerun is None for issue in report.issues)


def test_a_changed_risk_figure_is_caught(state):
    risk = state.risk_metrics
    changed = risk.model_copy(update={"max_drawdown": risk.max_drawdown / 2})
    report = critic.run_critic(state.model_copy(update={"risk_metrics": changed}))

    assert report.revision_requested is True
    assert any("largest fall" in issue.detail for issue in report.issues)


@pytest.mark.parametrize("garch_ran", [True, False])
def test_a_changed_baseline_is_caught(state, garch_ran):
    """The constant-volatility figures: the baseline with GARCH, the result itself without."""
    risk = state.risk_metrics
    wrong = {"p_goal_real": 1.0, "p_goal_nominal": 1.0}
    model = risk.volatility_model.model_copy(update={"fallback": not garch_ran})
    if garch_ran:
        baseline = state.monte_carlo_result.model_copy(update=wrong)
        update = {"volatility_model": model, "baseline": baseline}
    else:
        update = {"volatility_model": model, "baseline": None, **wrong}
    changed = risk.model_copy(update=update)
    report = critic.run_critic(state.model_copy(update={"risk_metrics": changed}))

    assert any("constant-volatility" in issue.detail for issue in report.issues)


def test_a_changed_option_asks_portfolio_to_run_again(state):
    candidates = state.strategy_candidates
    first = candidates.options[0].model_copy(update={"p_goal_real": 0.25})
    changed = candidates.model_copy(update={"options": [first, *candidates.options[1:]]})
    report = critic.run_critic(state.model_copy(update={"strategy_candidates": changed}))

    assert report.revision_requested is True
    [issue] = [issue for issue in report.issues if issue.type == "maths_mismatch"]
    assert issue.agent_to_rerun == "portfolio"
    assert first.name in issue.detail


def test_a_changed_saving_option_is_caught(state):
    candidates = state.strategy_candidates
    saving = candidates.saving_options[0].model_copy(update={"p_goal_real": 0.0001})
    changed = candidates.model_copy(update={"saving_options": [saving]})
    report = critic.run_critic(state.model_copy(update={"strategy_candidates": changed}))

    assert any(saving.name in issue.detail for issue in report.issues)


def test_missing_portfolio_output_asks_for_a_revision(state):
    report = critic.run_critic(state.model_copy(update={"strategy_candidates": None}))
    assert report.revision_requested is True
    assert any(issue.agent_to_rerun == "portfolio" for issue in report.issues)


# --- constraints --------------------------------------------------------------------------


def test_holding_an_excluded_asset_fails_without_a_revision(state):
    goal = state.goal.model_copy(update={"exclusions": ["cash"]})
    report = critic.run_critic(state.model_copy(update={"goal": goal}))

    assert report.passed is False
    assert report.revision_requested is False  # the same code would build the same mix
    assert "constraint_breach" in _types(report)
    assert any("CASH" in issue.detail and "excluded" in issue.detail for issue in report.issues)


def test_weights_that_do_not_add_up_are_caught(state):
    candidates = state.strategy_candidates
    good = candidates.options[0]
    broken = StrategyOption.model_construct(**{**good.model_dump(), "weights": {"CASH": 0.5}})
    changed = candidates.model_copy(update={"options": [broken, *candidates.options[1:]]})
    report = critic.run_critic(state.model_copy(update={"strategy_candidates": changed}))

    assert any("do not add up to 1" in issue.detail for issue in report.issues)


def test_a_negative_weight_is_caught(state):
    candidates = state.strategy_candidates
    good = candidates.options[0]
    broken = StrategyOption.model_construct(
        **{**good.model_dump(), "weights": {"CASH": 1.2, "DFMGI": -0.2}}
    )
    changed = candidates.model_copy(update={"options": [broken, *candidates.options[1:]]})
    report = critic.run_critic(state.model_copy(update={"strategy_candidates": changed}))

    assert any("long-only" in issue.detail for issue in report.issues)


# --- evidence and data quality ------------------------------------------------------------


def _news(url: str, evidence_url: str | None) -> SentimentEvidence:
    record = Evidence(
        source_id="news:1",
        claim="Headline published by a newspaper.",
        source_name="A newspaper, via NewsData.io",
        publisher="A newspaper",
        url=evidence_url,
        retrieved_at=datetime.now(UTC),
    )
    item = SentimentItem(headline="Markets rise", label="positive", score=0.9, url=url)
    return SentimentEvidence(status="ok", items=[item], evidence=[record])


def test_a_headline_without_its_record_fails_without_a_revision(state):
    news = _news("https://example.com/a", "https://example.com/other")
    report = critic.run_critic(state.model_copy(update={"sentiment_evidence": news}))

    assert report.passed is False
    assert report.revision_requested is False  # a revision does not rerun the news agent
    assert any("Markets rise" in issue.detail for issue in report.issues)


def test_a_cited_headline_passes(state):
    news = _news("https://example.com/a", "https://example.com/a")
    report = critic.run_critic(state.model_copy(update={"sentiment_evidence": news}))
    assert report.passed is True


def test_an_outside_record_without_a_link_is_caught(state):
    news = _news("https://example.com/a", None)
    report = critic.run_critic(state.model_copy(update={"sentiment_evidence": news}))
    assert any("has no link" in issue.detail for issue in report.issues)


def test_missing_risk_evidence_asks_risk_to_run_again(state):
    model = state.risk_metrics.volatility_model.model_copy(update={"evidence": []})
    risk = state.risk_metrics.model_copy(update={"volatility_model": model})
    report = critic.run_critic(state.model_copy(update={"risk_metrics": risk}))

    assert "missing_evidence" in _types(report)
    assert report.revision_requested is True


def test_failed_data_quality_fails_the_validation(state):
    quality = state.data_quality_report.model_copy(
        update={"passed": False, "stale_series": ["DFMGI is old."]}
    )
    report = critic.run_critic(state.model_copy(update={"data_quality_report": quality}))

    assert report.passed is False
    assert report.revision_requested is False
    assert "stale_data" in _types(report)


# --- the optional model note --------------------------------------------------------------


def test_the_model_note_is_added_and_never_changes_the_verdict(state):
    prompts = []

    def model(prompt, **kwargs):
        prompts.append(prompt)
        return "The prices are synthetic, so the figures show how the method works."

    clean = critic.run_critic(state, complete=model)
    assert clean.passed is True
    assert clean.issues[-1].type == "critique"
    assert clean.issues[-1].agent_to_rerun is None

    changed = state.monte_carlo_result.model_copy(update={"p_goal_real": 0.99})
    failing = critic.run_critic(
        state.model_copy(update={"monte_carlo_result": changed}), complete=model
    )
    assert failing.passed is False
    assert failing.revision_requested is True
    assert not any(character.isdigit() for prompt in prompts for character in prompt)


@pytest.mark.parametrize(
    "text",
    [
        "Only 36% of paths reach the goal.",
        "You should buy more equities.",
        "",
    ],
)
def test_a_model_note_with_a_number_or_advice_is_dropped(state, text):
    report = critic.run_critic(state, complete=lambda prompt, **kwargs: text)
    assert "critique" not in [issue.type for issue in report.issues]


def test_a_model_failure_only_means_no_note(state):
    def broken(prompt, **kwargs):
        raise TimeoutError("no answer")

    report = critic.run_critic(state, complete=broken)
    assert report.passed is True
    assert "critique" not in [issue.type for issue in report.issues]


# --- in the graph -------------------------------------------------------------------------


def test_a_revision_fixes_a_portfolio_built_on_stale_figures(monkeypatch):
    real = portfolio.run_portfolio
    calls = []

    def stale_once(state):
        calls.append(state.revision_count)
        candidates = real(state)
        if len(calls) > 1:
            return candidates
        first = candidates.options[0].model_copy(update={"p_goal_real": 0.25})
        return candidates.model_copy(update={"options": [first, *candidates.options[1:]]})

    monkeypatch.setattr(portfolio, "run_portfolio", stale_once)
    run = start_run(BASE_CASE)

    assert calls == [0, 1]
    assert run.revision_count == 1
    assert run.stage == "awaiting_approval"
    assert run.validation_report.passed is True
