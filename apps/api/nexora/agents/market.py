"""Market Research agent: price history and UAE inflation. Part A: Advait.

What it can and cannot get (checked 14 December 2026, docs/data-sources.md):

- **ADX and DFM prices: not available as open data.** Bayanat's Real-Time Data page only
  links to the ADX home page and to DFM's list of licensed (paid) market-data providers. There
  is no open price feed to read, so the risk agent gets ONE synthetic series from a fixed seed,
  and every place that shows it says so: the symbol, a coverage gap and its evidence record.
- **UAE inflation: available.** The World Bank's annual consumer-price inflation for the UAE,
  the source Bayanat lists as "UAE Data – the world bank" (CC BY 4.0). If the API cannot be
  reached, inflation_rate is None and a coverage gap says why; the plan's assumption is used.
- **Risk-free rate: none.** No open UAE source is on the plan; it stays None with a gap.

No language model is used, and nothing here is a number an LLM wrote.
"""

from __future__ import annotations

from datetime import UTC, date, datetime

import numpy as np

from nexora.assumptions import planning_basis
from nexora.data import worldbank
from nexora.schemas import Evidence, MarketResearch, PriceSeries, RunState

SYNTHETIC_SYMBOL = "SYNTHETIC-SERIES"
SYNTHETIC_LENGTH = 500
SYNTHETIC_SEED = 20261213
SYNTHETIC_PUBLISHER = "Nexora AI (synthetic data, not market data)"

NO_PRICES_GAP = (
    "ADX and DFM prices are not available as open data: Bayanat links only to the exchanges' "
    "sites and to licensed market-data providers. The price history is synthetic."
)
SYNTHETIC_GAP = (
    f"{SYNTHETIC_SYMBOL} is a synthetic series made from a fixed seed "
    f"({SYNTHETIC_SEED}), not market data."
)
NO_RISK_FREE_GAP = "No open source for a UAE risk-free rate is connected."


def synthetic_series(today: date) -> PriceSeries:
    """500 synthetic daily returns from a fixed seed. Never market data, and labelled as such."""
    rng = np.random.default_rng(SYNTHETIC_SEED)
    returns = rng.normal(loc=0.0003, scale=0.0095, size=SYNTHETIC_LENGTH)
    prices = 100.0 * np.cumprod(1.0 + returns)
    return PriceSeries(
        symbol=SYNTHETIC_SYMBOL,
        last_price=float(prices[-1]),
        data_date=today,
        daily_returns=[float(r) for r in returns],
    )


def synthetic_evidence(series: PriceSeries, at: datetime) -> Evidence:
    return Evidence(
        source_id="market:synthetic-series",
        claim=f"{SYNTHETIC_SYMBOL}: {SYNTHETIC_LENGTH} synthetic daily returns "
        f"(seed {SYNTHETIC_SEED}). Not market data: no open ADX or DFM price feed exists.",
        source_name="Synthetic price series",
        publisher=SYNTHETIC_PUBLISHER,
        url=None,
        retrieved_at=at,
        data_date=series.data_date,
    )


def inflation_evidence(value: worldbank.AnnualValue) -> Evidence:
    return Evidence(
        source_id=f"market:inflation:ARE:{value.year}",
        claim=f"UAE consumer-price inflation was {value.value:.2f}% in {value.year} "
        f"({worldbank.INFLATION_NAME}). {worldbank.LICENCE}.",
        source_name=f"UAE data: {worldbank.INFLATION_NAME}",
        publisher=worldbank.PUBLISHER,
        url=worldbank.INDICATOR_PAGE,
        retrieved_at=value.retrieved_at,
        data_date=date(value.year, 12, 31),
    )


def run_market(state: RunState) -> MarketResearch:
    del state  # The same market data for every goal.
    at = datetime.now(UTC)
    series = synthetic_series(at.date())
    gaps = [NO_PRICES_GAP, SYNTHETIC_GAP]
    evidence = [synthetic_evidence(series, at)]

    inflation: float | None = None
    try:
        value = worldbank.latest_inflation()
    except worldbank.WorldBankUnavailableError as exc:
        gaps.append(
            f"World Bank inflation could not be read ({exc}); the plan's inflation "
            "assumption is used."
        )
    else:
        inflation = value.as_decimal
        evidence.append(inflation_evidence(value))

    # The return and volatility the plan is calculated with, and where they come from.
    basis = planning_basis()
    evidence.append(basis.evidence("market")[0])
    if basis.index is None:
        gaps.append(basis.describe_return())

    gaps.append(NO_RISK_FREE_GAP)
    return MarketResearch(
        assets=[],
        benchmarks=[series],
        inflation_rate=inflation,
        risk_free_rate=None,
        coverage_gaps=gaps,
        evidence=evidence,
    )
