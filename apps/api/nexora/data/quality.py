"""Data quality checks used by the quality-gate node. Part A: Advait.

Signature from docs/Nexora_AI_Tech_Stack.md, section 6.1. It reads the research outputs in
RunState and fetches nothing. It checks four things: dates, currency and units, missing
values, and licence notes.

What fails the gate (``passed`` is False, and the run stops before risk):

- no price series with at least two daily returns, so the risk agent has nothing to measure;
- a price series whose daily returns look like percentages instead of decimals (a daily
  move above 100%), so every risk figure would be wrong;
- a price series dated in the future, which cannot be real data.

What is recorded but does not fail the gate, because the risk agent can still use the data:

- data older than its freshness limit, listed in ``stale_series``. Out-of-date data is marked
  as out of date, never shown as current. The critic lists each entry as a known limit.
  The limits:
  - price series: last trading date within ``PRICE_FRESHNESS_DAYS``;
  - yearly figures (World Bank inflation, CMA totals): the year is at most
    ``YEARLY_FRESHNESS_YEARS`` before this year;
  - news headlines: published within ``NEWS_FRESHNESS_DAYS``.
- an evidence timestamp that is not in UTC, or later than now;
- a series with too few returns while another series is usable;
- an inflation rate that looks like a percentage instead of a decimal (the plan uses its own
  inflation assumption, so this does not reach the figures).

Currency. A PriceSeries has no currency field: by the shared contract, prices are in AED and
returns are decimals. So the gate checks the units it can see: returns and the inflation rate.

Licence notes: one per source the run used, with the terms recorded in docs/data-sources.md.
The synthetic series always gets one, so it is never mistaken for licensed market data.

No language model is used.
"""

from __future__ import annotations

from datetime import UTC, date, datetime, timedelta

from nexora.agents.market import SYNTHETIC_SYMBOL
from nexora.data import cma, newsdata, worldbank
from nexora.schemas import DataQualityReport, Evidence, PriceSeries, RunState

PRICE_FRESHNESS_DAYS = 7  # a week covers weekends and public holidays
YEARLY_FRESHNESS_YEARS = 2  # yearly data is published months after the year ends
NEWS_FRESHNESS_DAYS = 7
CLOCK_SKEW = timedelta(minutes=5)  # tolerated difference between our clock and a source's

MIN_RETURNS = 2  # the risk agent needs at least two daily returns
MAX_DAILY_RETURN = 1.0  # a daily move above 100% means the returns are percentages
MAX_INFLATION = 1.0  # inflation above 100% a year means the rate is a percentage

SYNTHETIC_NOTE = f"{SYNTHETIC_SYMBOL} is synthetic development data, not licensed market data."
WORLD_BANK_NOTE = f"{worldbank.PUBLISHER}: CC BY 4.0. Attribution is given in each evidence record."
CMA_NOTE = (
    "Capital Market Authority (CMA) open data: may be reused and republished, citing CMA as "
    "the source, as each evidence record does."
)
NEWS_NOTE = (
    "NewsData.io free plan: attribution required, as each evidence record gives. Commercial "
    "use is not confirmed for the free plan."
)


def _today(now: datetime) -> date:
    return now.astimezone(UTC).date()


def _check_series(
    series: PriceSeries, now: datetime, report: DataQualityReport
) -> tuple[bool, bool]:
    """Records the series' problems. Returns (usable, blocking): usable when it has enough
    returns, blocking when a problem makes it unsafe for the risk agent."""
    symbol = series.symbol
    usable = len(series.daily_returns) >= MIN_RETURNS
    blocking = False
    if not usable:
        report.missing_values.append(
            f"{symbol}: {len(series.daily_returns)} daily return(s); the risk agent needs at "
            f"least {MIN_RETURNS}."
        )
    largest = max((abs(value) for value in series.daily_returns), default=0.0)
    if largest > MAX_DAILY_RETURN:
        report.currency_issues.append(
            f"{symbol}: a daily return of {largest:g} (above 100% in a day), so the returns "
            "look like percentages, not decimals."
        )
        blocking = usable
    today = _today(now)
    if series.data_date > today:
        report.stale_series.append(
            f"{symbol}: dated {series.data_date.isoformat()}, after today "
            f"({today.isoformat()}), so its freshness cannot be checked."
        )
        blocking = usable
    elif (today - series.data_date).days > PRICE_FRESHNESS_DAYS:
        report.stale_series.append(
            f"{symbol}, last {series.data_date.isoformat()}: older than "
            f"{PRICE_FRESHNESS_DAYS} days."
        )
    return usable, blocking


def _check_timestamps(records: list[Evidence], now: datetime, report: DataQualityReport) -> None:
    for record in records:
        at = record.retrieved_at
        offset = at.utcoffset()
        if offset is None or offset != timedelta(0):
            report.stale_series.append(
                f"{record.source_id}: retrieved_at {at.isoformat()} is not in UTC."
            )
        if at > now + CLOCK_SKEW:
            report.stale_series.append(
                f"{record.source_id}: retrieved_at {at.isoformat()} is later than now."
            )


def _check_yearly(
    records: list[Evidence], label: str, now: datetime, report: DataQualityReport
) -> None:
    """Yearly figures: the newest year must be recent enough."""
    years = [record.data_date.year for record in records if record.data_date is not None]
    if not years:
        return
    newest = max(years)
    oldest_allowed = _today(now).year - YEARLY_FRESHNESS_YEARS
    if newest < oldest_allowed:
        report.stale_series.append(
            f"{label}, last {newest}: older than {YEARLY_FRESHNESS_YEARS} years."
        )


def check_quality(state: RunState, *, now: datetime | None = None) -> DataQualityReport:
    """Checks the research outputs before the risk agent runs.

    ``now`` is for tests and defaults to the current UTC time.
    """
    now = now or datetime.now(UTC)
    report = DataQualityReport(passed=False)

    # Dates, units and missing values of the price series.
    market = state.market_research
    series = [*market.benchmarks, *market.assets] if market else []
    checked = [_check_series(item, now, report) for item in series]
    usable = any(ok for ok, _ in checked)
    blocking = any(block for _, block in checked)
    if not usable:
        report.missing_values.append("No price series with daily returns.")

    if market is not None and market.inflation_rate is not None:
        if abs(market.inflation_rate) > MAX_INFLATION:
            report.currency_issues.append(
                f"UAE inflation of {market.inflation_rate:g} looks like a percentage, not a "
                "decimal. The plan's own inflation assumption is used."
            )

    # Freshness of the yearly and dated sources, and every timestamp.
    market_records = market.evidence if market else []
    fundamental = state.fundamental_analysis
    fundamental_records = fundamental.evidence if fundamental else []
    news = state.sentiment_evidence
    news_records = news.evidence if news else []

    inflation_records = [r for r in market_records if r.source_id.startswith("market:inflation")]
    _check_yearly(inflation_records, "World Bank UAE inflation", now, report)
    index_records = [r for r in market_records if r.source_id == "market:assumption:return"]
    _check_yearly(index_records, "World Bank UAE share index", now, report)
    cma_records = [r for r in fundamental_records if r.source_id.startswith("fundamental:cma")]
    _check_yearly(cma_records, "CMA yearly totals", now, report)

    if news is not None:
        old = [
            item.headline
            for item in news.items
            if item.published_at is not None
            and now - item.published_at > timedelta(days=NEWS_FRESHNESS_DAYS)
        ]
        if old:
            report.stale_series.append(
                f"News: {len(old)} headline(s) older than {NEWS_FRESHNESS_DAYS} days, for "
                f"example '{old[0]}'."
            )

    _check_timestamps([*market_records, *fundamental_records, *news_records], now, report)

    # Licence notes, one per source the run used.
    if any(item.symbol == SYNTHETIC_SYMBOL for item in series):
        report.licence_notes.append(SYNTHETIC_NOTE)
    if any(r.publisher == worldbank.PUBLISHER for r in inflation_records):
        report.licence_notes.append(WORLD_BANK_NOTE)
    if any(r.publisher == cma.PUBLISHER for r in cma_records):
        report.licence_notes.append(CMA_NOTE)
    if any(newsdata.HOME_PAGE in r.claim for r in news_records):
        report.licence_notes.append(NEWS_NOTE)

    report.passed = usable and not blocking
    return report
