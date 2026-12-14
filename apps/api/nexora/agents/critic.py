"""Validation & Critic agent: checks every claim and re-checks the maths.

Moved from Part C (Alex) to Advait. Signature from docs/Nexora_AI_Tech_Stack.md, section 6.1.

Every check is plain Python; the verdict never comes from a language model.

1. Evidence. Every output that states facts carries evidence: market research, fundamental
   research and news each need records for what they report, every scored headline needs a
   record with the same link, and the risk agent's volatility model needs its engine records.
   A record without a link must be Nexora's own (engine figures, synthetic data).
2. Maths. The engine is seeded, so its figures can be recomputed exactly: the plan's
   simulation, the risk agent's drawdown, daily CVaR and constant-volatility baseline, and the
   goal probability and median of every allocation and saving option.
3. Constraints. Every allocation, the benchmark included, is long-only, adds up to 1 and holds
   nothing the person excluded.
4. Data quality. The quality gate's report is there and passed.

Revisions. The one revision reruns risk, then portfolio, then the critic. So a revision is
asked for only for problems in those two agents' outputs that a fresh run can fix: a missing
output, or figures that do not match a recomputation from the current state (for example a
portfolio built on older risk figures). Problems a rerun cannot fix (missing research
evidence, a breached exclusion, data that failed the quality gate) fail the validation
without a revision, and the person sees them at review. Only issues that come with a
revision name an agent, because the app shows that agent as asked to run again.

Known limits are notes, not failures: the synthetic price series, unavailable news, missing
company data, data the quality gate passed but marked (out of date, a series too short to
use, a unit it could not use) and the fallbacks the risk and portfolio agents used. They are
issues of type 'other' with no agent.

The optional language-model note. When a model key is set, the model writes one or two
sentences reviewing the plan's caveats. It sees only check names and the notes' wording with
every figure removed, and its text is dropped if it holds a digit, an amount, a percentage or
a recommendation. It is added as a 'critique' issue and never changes 'passed', the revision
or any number.
"""

from __future__ import annotations

import math
from collections.abc import Callable, Iterable
from dataclasses import dataclass

from nexora import llm
from nexora.assistant.phrasing import acceptable, redact
from nexora.config import get_settings
from nexora.engine.monte_carlo import simulate
from nexora.engine.risk import daily_cvar, max_drawdown
from nexora.plan import planning_assumptions
from nexora.schemas import (
    Evidence,
    Goal,
    MonteCarloResult,
    PriceSeries,
    RunState,
    StrategyOption,
    ValidationIssue,
    ValidationReport,
)
from nexora.schemas.common import AgentName
from nexora.schemas.quant import WEIGHT_SUM_TOLERANCE
from nexora.schemas.run import MAX_REVISIONS

NEXORA_PUBLISHER_PREFIX = "Nexora AI"  # engine figures and synthetic data have no link

# Seeded engine figures are recomputed exactly; the tolerances only absorb float rounding.
PROBABILITY_TOLERANCE = 1e-9
RELATIVE_TOLERANCE = 1e-6
ABSOLUTE_TOLERANCE = 1e-6

CRITIQUE_SYSTEM_PROMPT = (
    "You review a financial plan's checks for Nexora AI, a decision-support tool for people in "
    "the UAE. In one or two short sentences of plain English, say which caveat matters most "
    "for the person reading the plan. Rules: write no digits, amounts, percentages or number "
    "words. Never recommend buying, selling or holding anything, never say what the person "
    "should do, never promise or predict returns. Do not name companies, tickers or products."
)

Complete = Callable[..., str]


@dataclass(frozen=True)
class _Finding:
    """One check that did not pass, before it becomes a ValidationIssue."""

    type: str
    detail: str
    rerun: AgentName | None = None  # risk or portfolio, when a fresh run can fix it


def _close(a: float, b: float) -> bool:
    return math.isclose(a, b, rel_tol=RELATIVE_TOLERANCE, abs_tol=ABSOLUTE_TOLERANCE)


def _same_probability(a: float, b: float) -> bool:
    return abs(a - b) <= PROBABILITY_TOLERANCE


def _excluded(goal: Goal) -> set[str]:
    return {item.strip().casefold() for item in goal.exclusions if item.strip()}


# --- 1. evidence --------------------------------------------------------------------------


def _record_problems(records: Iterable[Evidence], label: str) -> list[_Finding]:
    """A record without a link must be Nexora's own figure or data."""
    return [
        _Finding(
            "missing_evidence",
            f"{label}: the record '{record.source_id}' from {record.publisher} has no link "
            "to its source.",
        )
        for record in records
        if record.url is None and not record.publisher.startswith(NEXORA_PUBLISHER_PREFIX)
    ]


def _check_evidence(state: RunState) -> list[_Finding]:
    findings: list[_Finding] = []

    market = state.market_research
    if market is not None:
        has_facts = bool(market.assets or market.benchmarks) or market.inflation_rate is not None
        if has_facts and not market.evidence:
            findings.append(
                _Finding("missing_evidence", "Market research reports data without evidence.")
            )
        findings += _record_problems(market.evidence, "Market research")

    fundamental = state.fundamental_analysis
    if fundamental is not None:
        if fundamental.issuers and not fundamental.evidence:
            findings.append(
                _Finding(
                    "missing_evidence",
                    "Fundamental research reports company facts without evidence.",
                )
            )
        findings += _record_problems(fundamental.evidence, "Fundamental research")

    news = state.sentiment_evidence
    if news is not None:
        cited = {record.url for record in news.evidence if record.url}
        uncited = [item.headline for item in news.items if not item.url or item.url not in cited]
        if uncited:
            findings.append(
                _Finding(
                    "missing_evidence",
                    f"News: {len(uncited)} scored headline(s) have no evidence record with "
                    f"the same link, for example '{uncited[0]}'.",
                )
            )
        findings += _record_problems(news.evidence, "News")

    risk = state.risk_metrics
    if risk is not None:
        model = risk.volatility_model
        if model is None or not model.evidence:
            findings.append(
                _Finding(
                    "missing_evidence",
                    "Risk: the volatility model and its figures have no evidence records.",
                    rerun="risk",
                )
            )
        else:
            findings += _record_problems(model.evidence, "Risk")
    return findings


# --- 2. maths -----------------------------------------------------------------------------


def _risk_series(state: RunState) -> PriceSeries | None:
    """The series the risk agent fitted: the one its model names, else the longest."""
    research = state.market_research
    candidates = [*research.benchmarks, *research.assets] if research else []
    usable = [series for series in candidates if len(series.daily_returns) >= 2]
    if not usable:
        return None
    model = state.risk_metrics.volatility_model if state.risk_metrics else None
    named = [series for series in usable if model and series.symbol == model.series]
    return named[0] if named else max(usable, key=lambda series: len(series.daily_returns))


def _plan_simulation(state: RunState, rate: float, volatility: float) -> MonteCarloResult:
    goal = state.goal
    inflation = planning_assumptions(goal).inflation
    return simulate(
        goal.current_savings,
        goal.monthly_saving,
        rate,
        inflation,
        goal.years,
        volatility,
        goal.target_amount,
    )


def _check_plan_simulation(state: RunState) -> list[_Finding]:
    stored = state.monte_carlo_result
    if stored is None:
        return [_Finding("maths_mismatch", "The plan's simulation is missing.", rerun="risk")]
    assumptions = planning_assumptions(state.goal)
    fresh = _plan_simulation(state, assumptions.annual_rate, assumptions.volatility)
    if (
        _same_probability(stored.p_goal_real, fresh.p_goal_real)
        and _same_probability(stored.p_goal_nominal, fresh.p_goal_nominal)
        and _close(stored.median_real, fresh.median_real)
    ):
        return []
    return [
        _Finding(
            "maths_mismatch",
            "The plan's simulation does not match the engine run again on the same goal and "
            "assumptions.",
            rerun="risk",
        )
    ]


def _check_risk(state: RunState) -> list[_Finding]:
    risk = state.risk_metrics
    if risk is None:
        return [_Finding("maths_mismatch", "The risk figures are missing.", rerun="risk")]
    findings: list[_Finding] = []
    series = _risk_series(state)
    if series is None:
        return [
            _Finding(
                "maths_mismatch",
                "The risk figures cannot be checked: the run has no price series.",
            )
        ]
    returns = series.daily_returns
    if not _close(risk.max_drawdown, min(1.0, max_drawdown(returns))):
        findings.append(
            _Finding(
                "maths_mismatch",
                f"Risk: the largest fall does not match {series.symbol} recomputed.",
                rerun="risk",
            )
        )
    if not _close(risk.cvar_95, daily_cvar(returns)):
        findings.append(
            _Finding(
                "maths_mismatch",
                f"Risk: the daily CVaR does not match {series.symbol} recomputed.",
                rerun="risk",
            )
        )

    # The constant-volatility simulation: the baseline, or the result itself in the fallback.
    model = risk.volatility_model
    rate = planning_assumptions(state.goal).annual_rate
    fresh = _plan_simulation(state, rate, risk.annual_volatility)
    if model is not None and model.fallback:
        stored_real, stored_nominal = risk.p_goal_real, risk.p_goal_nominal
    elif risk.baseline is not None:
        stored_real, stored_nominal = risk.baseline.p_goal_real, risk.baseline.p_goal_nominal
    else:
        stored_real = stored_nominal = None
    if stored_real is not None and not (
        _same_probability(stored_real, fresh.p_goal_real)
        and _same_probability(stored_nominal, fresh.p_goal_nominal)
    ):
        findings.append(
            _Finding(
                "maths_mismatch",
                "Risk: the constant-volatility simulation does not match the engine run again.",
                rerun="risk",
            )
        )
    return findings


def _check_option_maths(state: RunState, option: StrategyOption) -> _Finding | None:
    fresh = _plan_simulation(state, option.expected_return, option.volatility)
    if _same_probability(option.p_goal_real, fresh.p_goal_real) and _close(
        option.median_real_value, fresh.median_real
    ):
        return None
    return _Finding(
        "maths_mismatch",
        f"Portfolio: the figures for '{option.name}' do not match the engine run again with "
        "its return and volatility.",
        rerun="portfolio",
    )


def _check_portfolio(state: RunState) -> list[_Finding]:
    candidates = state.strategy_candidates
    if candidates is None:
        return [
            _Finding("maths_mismatch", "The allocation options are missing.", rerun="portfolio")
        ]
    goal = state.goal
    excluded = _excluded(goal)
    findings: list[_Finding] = []
    allocations = [*candidates.options, candidates.benchmark]
    if not candidates.options:
        findings.append(_Finding("constraint_breach", "Portfolio: there is no allocation option."))

    for option in allocations:
        weights = option.weights
        if not weights or any(not 0 <= weight <= 1 for weight in weights.values()):
            findings.append(
                _Finding(
                    "constraint_breach",
                    f"Portfolio: '{option.name}' has a weight outside 0 to 1 (long-only).",
                )
            )
        elif abs(sum(weights.values()) - 1) > WEIGHT_SUM_TOLERANCE:
            findings.append(
                _Finding(
                    "constraint_breach",
                    f"Portfolio: the weights of '{option.name}' do not add up to 1.",
                )
            )
        held = sorted(
            symbol
            for symbol, weight in weights.items()
            if weight > 0 and symbol.casefold() in excluded
        )
        if held:
            findings.append(
                _Finding(
                    "constraint_breach",
                    f"Portfolio: '{option.name}' holds {', '.join(held)}, which the person "
                    "excluded.",
                )
            )
        mismatch = _check_option_maths(state, option)
        if mismatch:
            findings.append(mismatch)

    inflation = planning_assumptions(goal).inflation
    for saving in candidates.saving_options:
        reproduced = any(
            _same_probability(
                saving.p_goal_real,
                simulate(
                    goal.current_savings,
                    saving.monthly_saving,
                    option.expected_return,
                    inflation,
                    saving.years,
                    option.volatility,
                    goal.target_amount,
                ).p_goal_real,
            )
            for option in allocations
        )
        if not reproduced:
            findings.append(
                _Finding(
                    "maths_mismatch",
                    f"Portfolio: the probability for '{saving.name}' does not match the engine "
                    "with any of the allocations' returns.",
                    rerun="portfolio",
                )
            )
    return findings


# --- 4. data quality ----------------------------------------------------------------------


def _check_quality(state: RunState) -> list[_Finding]:
    report = state.data_quality_report
    if report is None:
        return [_Finding("stale_data", "The data quality report is missing.")]
    if report.passed:
        return []
    problems = [*report.stale_series, *report.missing_values, *report.currency_issues]
    reason = "; ".join(problems) or "the data did not pass the checks"
    return [_Finding("stale_data", f"Data quality: {reason}.")]


# --- known limits -------------------------------------------------------------------------


def _notes(state: RunState) -> list[str]:
    """Known limits of the data and the methods, shown to the person, never failures."""
    notes: list[str] = []
    quality = state.data_quality_report
    if quality is not None:
        notes += quality.licence_notes
        if quality.passed:  # a failed report is a failure, listed by _check_quality
            notes += [f"Date check: {item}" for item in quality.stale_series]
            notes += [*quality.missing_values, *quality.currency_issues]
    market = state.market_research
    notes += market.coverage_gaps if market else []
    fundamental = state.fundamental_analysis
    notes += fundamental.coverage_gaps if fundamental else []
    news = state.sentiment_evidence
    if news is not None and news.status == "unavailable":
        notes.append("News sentiment was unavailable for this run, so the plan does not use it.")
    risk = state.risk_metrics
    if risk is not None and risk.fallback_note:
        notes.append(risk.fallback_note)
    candidates = state.strategy_candidates
    if candidates is not None and candidates.fallback_note:
        notes.append(candidates.fallback_note)
    unique: list[str] = []
    for note in notes:
        if note and note not in unique:
            unique.append(note)
    return unique


# --- the optional language-model note ------------------------------------------------------


def _critique(checks_failed: list[str], notes: list[str], complete: Complete | None) -> str | None:
    """One or two digit-free sentences on the plan's caveats, or None."""
    if complete is None:
        if not get_settings().llm_enabled:
            return None
        complete = llm.complete
    failed = "; ".join(redact(item) for item in checks_failed) or "none"
    caveats = "; ".join(redact(item) for item in notes) or "none"
    prompt = f"Checks that did not pass: {failed}.\nKnown limits of the data: {caveats}."
    try:
        text = complete(prompt, system=CRITIQUE_SYSTEM_PROMPT, max_tokens=160)
    except Exception:  # A model or network failure only means there is no note.
        return None
    return text.strip() if acceptable(text) else None


# --- the agent ----------------------------------------------------------------------------


def run_critic(state: RunState, *, complete: Complete | None = None) -> ValidationReport:
    """Checks the run's claims, figures, constraints and data quality.

    ``passed`` is True when every check passes. ``revision_requested`` is True when a check
    on the risk or portfolio output failed in a way a fresh run of those agents can fix, and
    the run has not used its one revision. ``complete`` replaces the language-model call in
    tests.
    """
    findings = [
        *_check_evidence(state),
        *_check_quality(state),
        *_check_plan_simulation(state),
        *_check_risk(state),
        *_check_portfolio(state),
    ]
    can_revise = state.revision_count < MAX_REVISIONS
    revision = can_revise and any(finding.rerun for finding in findings)

    issues = [
        ValidationIssue(
            type=finding.type,
            detail=finding.detail,
            agent_to_rerun=finding.rerun if revision else None,
        )
        for finding in findings
    ]
    notes = _notes(state)
    issues += [
        ValidationIssue(type="other", detail=f"Known limit: {note}", agent_to_rerun=None)
        for note in notes
    ]
    critique = _critique([finding.detail for finding in findings], notes, complete)
    if critique:
        issues.append(ValidationIssue(type="critique", detail=critique, agent_to_rerun=None))

    return ValidationReport(passed=not findings, issues=issues, revision_requested=revision)
