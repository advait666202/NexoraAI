"""Data quality checks used by the quality-gate node. Part A: Advait.

Signature from docs/Nexora_AI_Tech_Stack.md, section 6.1. The gate passes only when the run
has at least one price series the risk agent can use (two or more daily returns) and no
series is older than its freshness limit. Every finding is written in plain words, so the
critic and the screens can repeat it as it is. Currency is AED by contract (PriceSeries
carries no currency field), so there is nothing to check there yet.
"""

from __future__ import annotations

from datetime import UTC, date, datetime

from nexora.schemas import DataQualityReport, PriceSeries, RunState

# Trading data older than this many calendar days is stale (covers weekends and holidays).
FRESHNESS_DAYS = 7
MIN_RETURNS = 2

NO_PRICES = (
    "No price series: market research returned no prices, so risk cannot be measured "
    "from market data."
)


def _series(state: RunState) -> list[PriceSeries]:
    research = state.market_research
    return [*research.benchmarks, *research.assets] if research else []


def check_quality(state: RunState, *, today: date | None = None) -> DataQualityReport:
    """Dates, missing values, currency and licence notes for the run's market data.

    Args:
        state: The run, after the research step.
        today: The date to measure freshness from, for tests. Defaults to today in UTC.
    """
    day = today or datetime.now(UTC).date()
    series = _series(state)
    missing: list[str] = []
    stale: list[str] = []
    usable = 0
    for item in series:
        if len(item.daily_returns) < MIN_RETURNS:
            missing.append(f"{item.symbol}: fewer than {MIN_RETURNS} daily returns.")
        else:
            usable += 1
        if (day - item.data_date).days > FRESHNESS_DAYS:
            stale.append(f"{item.symbol}, last {item.data_date.isoformat()}")
    if not series:
        missing.append(NO_PRICES)
    return DataQualityReport(
        passed=usable > 0 and not stale,
        stale_series=stale,
        missing_values=missing,
    )
