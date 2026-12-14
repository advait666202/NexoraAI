"""Development stand-ins for agents that are not built yet, used only when USE_STUBS=1. Part A.

One stand-in per agent, with the same name as the real function in
docs/Nexora_AI_Tech_Stack.md, section 6.1, so the whole graph runs before the real agents and
data are ready. They never pass themselves off as real data:

- The quality stand-in passes when there is a price series with history, and notes that the
  series is synthetic.

Profiling, market research, fundamental research, news, risk, portfolio and the critic have no
stand-in: their real agents always run (see each agent's module for what data it can and cannot
get).
"""

from __future__ import annotations

from datetime import UTC, datetime

from nexora.agents.market import SYNTHETIC_SYMBOL
from nexora.schemas import (
    DataQualityReport,
    RunState,
)

STUB_PUBLISHER = "Nexora AI (development stub)"
STUB_SYMBOL = SYNTHETIC_SYMBOL  # the market agent's labelled synthetic series


def _now() -> datetime:
    return datetime.now(UTC)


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
