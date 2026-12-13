"""Validation & Critic agent: checks every claim and re-checks the maths. Part C: Alex.

Signature from docs/Nexora_AI_Tech_Stack.md, section 6.1. Deterministic checks only (the
short LLM critique is not added yet), so every issue is reproducible:

- every coverage gap the research agents reported, and news being unavailable;
- the quality gate's stale series and missing values;
- risk figures that are missing, or that lack their engine evidence;
- plan options that were not built;
- the plan's Monte Carlo result, re-run from the same inputs and seed, must match exactly.

It asks for the one allowed revision only when re-running an agent could fix an issue
(an issue names agent_to_rerun) and no revision has been used yet. A data source that is not
connected cannot be fixed by a re-run, so those issues never ask for one.
"""

from __future__ import annotations

from nexora.engine.monte_carlo import simulate
from nexora.plan import simulation_inputs
from nexora.schemas import MAX_REVISIONS, RunState, ValidationIssue, ValidationReport

RISK_EVIDENCE_IDS = (
    "risk:volatility_model",
    "risk:var_1y_95",
    "risk:cvar_1y_95",
    "risk:max_drawdown",
)
NEWS_GAP = "News and sentiment: no text source is connected, so no sentiment was scored."


def plan_simulation_inputs(state: RunState) -> dict[str, float | int]:
    """The inputs of the plan's own Monte Carlo (RunState.monte_carlo_result)."""
    profile = state.investor_profile
    return simulation_inputs(state.goal, profile.volatility_assumption if profile else None)


def _research_issues(state: RunState) -> list[ValidationIssue]:
    issues = []
    for part in (state.market_research, state.fundamental_analysis):
        for gap in part.coverage_gaps if part else []:
            issues.append(ValidationIssue(type="missing_evidence", detail=gap))
    if state.sentiment_evidence is None or state.sentiment_evidence.status == "unavailable":
        issues.append(ValidationIssue(type="missing_evidence", detail=NEWS_GAP))
    quality = state.data_quality_report
    if quality:
        for series in quality.stale_series:
            issues.append(ValidationIssue(type="stale_data", detail=f"Stale series: {series}."))
        for gap in quality.missing_values:
            issues.append(ValidationIssue(type="missing_evidence", detail=gap))
    return issues


def _risk_issues(state: RunState) -> list[ValidationIssue]:
    risk = state.risk_metrics
    if risk is None:
        volatility = plan_simulation_inputs(state)["volatility"]
        return [
            ValidationIssue(
                type="missing_evidence",
                detail="Risk metrics (volatility, drawdown, value at risk) were not computed, "
                "because no usable price history passed the quality gate. The goal probability "
                f"uses the planning assumption of {volatility:.0%} volatility a year instead.",
            )
        ]
    recorded = (
        {item.source_id for item in risk.volatility_model.evidence}
        if risk.volatility_model
        else set()
    )
    missing = [source_id for source_id in RISK_EVIDENCE_IDS if source_id not in recorded]
    if not missing:
        return []
    return [
        ValidationIssue(
            type="missing_evidence",
            detail=f"Risk figures without engine evidence: {', '.join(missing)}.",
            agent_to_rerun="risk",
        )
    ]


def _maths_issues(state: RunState) -> list[ValidationIssue]:
    result = state.monte_carlo_result
    if result is None:
        return [
            ValidationIssue(
                type="maths_mismatch",
                detail="The plan's Monte Carlo result is missing.",
                agent_to_rerun="risk",
            )
        ]
    if simulate(**plan_simulation_inputs(state)) != result:
        return [
            ValidationIssue(
                type="maths_mismatch",
                detail="The plan's Monte Carlo result does not match a re-run with the same "
                "inputs and seed.",
                agent_to_rerun="risk",
            )
        ]
    return []


def _option_issues(state: RunState) -> list[ValidationIssue]:
    if state.strategy_candidates is not None:
        return []
    has_assets = bool(state.market_research and state.market_research.assets)
    reason = (
        "the portfolio agent is not built yet"
        if has_assets
        else "the portfolio agent needs asset prices, and none were fetched"
    )
    return [
        ValidationIssue(type="missing_evidence", detail=f"No plan options were built: {reason}.")
    ]


def run_critic(state: RunState) -> ValidationReport:
    """Every issue found in the run, and whether the one revision is worth asking for."""
    issues = [
        *_research_issues(state),
        *_risk_issues(state),
        *_maths_issues(state),
        *_option_issues(state),
    ]
    fixable = any(issue.agent_to_rerun is not None for issue in issues)
    return ValidationReport(
        passed=not issues,
        issues=issues,
        revision_requested=fixable and state.revision_count < MAX_REVISIONS,
    )
