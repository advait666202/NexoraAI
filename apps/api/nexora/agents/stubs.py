"""Development stand-ins for agents that are not built yet, used only when USE_STUBS=1. Part A.

One stand-in per agent, with the same name as the real function in
docs/Nexora_AI_Tech_Stack.md, section 6.1, so the whole graph runs before the real agents and
data are ready. They never pass themselves off as real data:

- Fundamental reports nothing and says why (coverage gaps).
- The critic stand-in passes the plan and records, as an issue, that it is a stand-in.

Profiling, market research, news, risk and portfolio have no stand-in: their real agents
always run. Profiling needs no data; market research serves its own labelled synthetic price
series (no open ADX or DFM feed exists) and World Bank inflation (agents/market.py).
"""

from __future__ import annotations

from datetime import UTC, datetime

from nexora.agents.market import SYNTHETIC_SYMBOL
from nexora.schemas import (
    DataQualityReport,
    FundamentalAnalysis,
    RunState,
    ValidationIssue,
    ValidationReport,
)

STUB_PUBLISHER = "Nexora AI (development stub)"
STUB_SYMBOL = SYNTHETIC_SYMBOL  # the market agent's labelled synthetic series
STUB_NOTE = "Development stub (USE_STUBS=1): no Bayanat data is connected."


def _now() -> datetime:
    return datetime.now(UTC)


def run_fundamental(state: RunState) -> FundamentalAnalysis:
    """No issuer data without Bayanat: an empty result that says so."""
    del state
    return FundamentalAnalysis(issuers=[], coverage_gaps=[STUB_NOTE], evidence=[])


def check_quality(state: RunState) -> DataQualityReport:
    """Passes when there is a price series with history, and notes that the data is a stand-in."""
    research = state.market_research
    series = [*research.benchmarks, *research.assets] if research else []
    usable = [s for s in series if len(s.daily_returns) >= 2]
    return DataQualityReport(
        passed=bool(usable),
        stale_series=[],
        missing_values=[] if usable else ["No price series with daily returns."],
        currency_issues=[],
        licence_notes=[f"{STUB_SYMBOL} is synthetic development data, not licensed market data."],
    )


def run_critic(state: RunState) -> ValidationReport:
    """Passes the plan, and records that no real critique was done."""
    del state
    return ValidationReport(
        passed=True,
        issues=[
            ValidationIssue(
                type="other",
                detail="Development stub: the Validation and Critic agent is not built yet, so "
                "claims were not checked against the evidence.",
                agent_to_rerun=None,
            )
        ],
        revision_requested=False,
    )
