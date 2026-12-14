"""Planning assumptions from published UAE data. Part A.

- Expected return: the compound average of the last RETURN_YEARS published yearly changes of
  the UAE share index (World Bank, S&P Global Equity Indices). Price only, so dividends are
  not counted and the figure is on the low side.
- Volatility: the sample standard deviation of the same yearly changes.
- Inflation: the latest published UAE consumer-price inflation (World Bank).

These are published yearly figures, updated when the World Bank updates them. They are not
live market prices. A value that cannot be read falls back to the platform default
(docs/Nexora_AI_Tech_Stack.md, section 6.1), and its evidence record says so.

Past returns do not predict future returns. No language model is used.
"""

from __future__ import annotations

import logging
import math
import statistics
import time
from dataclasses import dataclass
from datetime import UTC, date, datetime

from nexora.data import worldbank
from nexora.schemas import Evidence, PlanAssumptions

logger = logging.getLogger(__name__)

DEFAULT_ASSUMPTIONS = PlanAssumptions(annual_rate=0.08, inflation=0.03, volatility=0.15)
RETURN_YEARS = 10
CACHE_SECONDS = 3600.0
RETRY_SECONDS = 60.0  # after a fallback, so an outage does not slow every calculation


@dataclass(frozen=True)
class Basis:
    """The assumptions and where each came from."""

    assumptions: PlanAssumptions
    index: worldbank.AnnualSeries | None  # None: return and volatility are the defaults
    inflation: worldbank.AnnualValue | None  # None: inflation is the default
    computed_at: datetime

    @property
    def window(self) -> tuple[tuple[int, float], ...]:
        return self.index.points[-RETURN_YEARS:] if self.index else ()

    def describe_return(self) -> str:
        if not self.window:
            return (
                "World Bank share index data could not be read, so the platform default "
                "return and volatility are used."
            )
        first, last = self.window[0][0], self.window[-1][0]
        return (
            f"UAE share index, {first} to {last}: compound average "
            f"{self.assumptions.annual_rate:.2%} a year, volatility "
            f"{self.assumptions.volatility:.2%} (price only, without dividends). Past returns "
            "do not predict future returns."
        )

    def describe_inflation(self) -> str:
        if self.inflation is None:
            return (
                "World Bank inflation could not be read, so the platform default "
                f"{self.assumptions.inflation:.2%} is used."
            )
        return f"UAE inflation {self.assumptions.inflation:.2%} ({self.inflation.year})."

    def evidence(self, prefix: str) -> list[Evidence]:
        """One record for the return and volatility, one for inflation."""
        index = Evidence(
            source_id=f"{prefix}:assumption:return",
            claim=self.describe_return(),
            source_name=f"UAE data: {worldbank.INDEX_NAME}"
            if self.index
            else "Nexora planning assumptions (platform defaults)",
            publisher=worldbank.PUBLISHER if self.index else "Nexora AI",
            url=worldbank.INDEX_PAGE if self.index else None,
            retrieved_at=self.index.retrieved_at if self.index else self.computed_at,
            data_date=date(self.window[-1][0], 12, 31) if self.window else None,
        )
        inflation = Evidence(
            source_id=f"{prefix}:assumption:inflation",
            claim=self.describe_inflation(),
            source_name=f"UAE data: {worldbank.INFLATION_NAME}"
            if self.inflation
            else "Nexora planning assumptions (platform defaults)",
            publisher=worldbank.PUBLISHER if self.inflation else "Nexora AI",
            url=worldbank.INDICATOR_PAGE if self.inflation else None,
            retrieved_at=self.inflation.retrieved_at if self.inflation else self.computed_at,
            data_date=date(self.inflation.year, 12, 31) if self.inflation else None,
        )
        return [index, inflation]


_cached: tuple[float, Basis] | None = None


def clear_cache() -> None:
    global _cached
    _cached = None


def _build() -> Basis:
    rate, volatility = DEFAULT_ASSUMPTIONS.annual_rate, DEFAULT_ASSUMPTIONS.volatility
    inflation_rate = DEFAULT_ASSUMPTIONS.inflation

    index: worldbank.AnnualSeries | None = None
    try:
        series = worldbank.index_returns()
    except worldbank.WorldBankUnavailableError as exc:
        logger.warning("Share index unavailable, using the default return: %s", exc)
    else:
        changes = [value / 100.0 for _, value in series.points[-RETURN_YEARS:]]
        if len(changes) == RETURN_YEARS and all(change > -1 for change in changes):
            growth = math.prod(1 + change for change in changes)
            rate = round(growth ** (1 / RETURN_YEARS) - 1, 4)
            volatility = round(statistics.stdev(changes), 4)
            index = series
        else:
            logger.warning("Share index has too few usable years, using the default return")

    inflation: worldbank.AnnualValue | None = None
    try:
        inflation = worldbank.latest_inflation()
    except worldbank.WorldBankUnavailableError as exc:
        logger.warning("Inflation unavailable, using the default: %s", exc)
    else:
        inflation_rate = round(inflation.as_decimal, 4)

    return Basis(
        assumptions=PlanAssumptions(
            annual_rate=rate, inflation=inflation_rate, volatility=volatility
        ),
        index=index,
        inflation=inflation,
        computed_at=datetime.now(UTC),
    )


def planning_basis() -> Basis:
    """The current assumptions with their sources, cached so one run uses one set of figures."""
    global _cached
    now = time.monotonic()
    if _cached is not None:
        saved_at, basis = _cached
        complete = basis.index is not None and basis.inflation is not None
        if now - saved_at < (CACHE_SECONDS if complete else RETRY_SECONDS):
            return basis
    basis = _build()
    _cached = (now, basis)
    return basis
