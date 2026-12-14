"""Market Research agent: price history and UAE inflation. Part A: Advait.

What it can and cannot get (checked 14 December 2026, docs/data-sources.md):

- **DFM General Index: from a downloaded file** (nexora.data.dfm), real daily closes but not a
  live feed. Without the file there is no price series: nothing is generated in its place.
- **ADX prices: none.** No free source with price history is connected.
- **UAE inflation: available.** The World Bank's annual consumer-price inflation for the UAE,
  the source Bayanat lists as "UAE Data – the world bank" (CC BY 4.0). If the API cannot be
  reached, inflation_rate is None and a coverage gap says why; the plan's assumption is used.
- **Risk-free rate: none.** No open UAE source is on the plan; it stays None with a gap.

No language model is used, and nothing here is a number an LLM wrote.
"""

from __future__ import annotations

from datetime import date

from nexora.assumptions import planning_basis
from nexora.data import dfm, worldbank
from nexora.schemas import Evidence, MarketResearch, PriceSeries, RunState

NO_ADX_GAP = "No ADX price history is connected: no free source for it was found."
NOT_LIVE_GAP = (
    "DFM prices come from a file downloaded from DFM, not a live feed, so they are only as "
    "new as the last download."
)
NO_RISK_FREE_GAP = "No open source for a UAE risk-free rate is connected."


def price_series(data: dfm.DailyCloses) -> PriceSeries:
    return PriceSeries(
        symbol=dfm.SYMBOL,
        last_price=data.closes[-1],
        data_date=data.days[-1],
        daily_returns=data.returns,
    )


def price_evidence(data: dfm.DailyCloses) -> Evidence:
    return Evidence(
        source_id="market:dfm:dfmgi",
        claim=f"{dfm.SYMBOL} closed at {data.closes[-1]:,.2f} points on "
        f"{data.days[-1].isoformat()}; {len(data.closes)} daily closes from "
        f"{data.days[0].isoformat()}, downloaded from DFM.",
        source_name=dfm.NAME,
        publisher=dfm.PUBLISHER,
        url=dfm.PAGE,
        retrieved_at=data.read_at,
        data_date=data.days[-1],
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
    benchmarks: list[PriceSeries] = []
    gaps = [NO_ADX_GAP]
    evidence: list[Evidence] = []
    try:
        data = dfm.daily_closes()
    except dfm.DfmDataUnavailableError as exc:
        gaps.append(f"No DFM price history: {exc}.")
    else:
        benchmarks.append(price_series(data))
        evidence.append(price_evidence(data))
        gaps.append(NOT_LIVE_GAP)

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
        benchmarks=benchmarks,
        inflation_rate=inflation,
        risk_free_rate=None,
        coverage_gaps=gaps,
        evidence=evidence,
    )
