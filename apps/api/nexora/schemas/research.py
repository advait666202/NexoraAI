"""Outputs of the research agents and the quality gate (Part A, Bayanat data).

Each research output lists what Bayanat could not provide in coverage_gaps, and
carries an Evidence record for every fact it reports.
"""

from datetime import date
from typing import Literal

from pydantic import AwareDatetime, Field

from nexora.schemas.common import Evidence, NexoraModel, Probability, Rate


class PriceSeries(NexoraModel):
    """Recent prices for one listed asset or one market index."""

    symbol: str = Field(
        min_length=1,
        description="Ticker or index code, e.g. 'ADNOCDIST' or 'FADGI'.",
    )
    last_price: float = Field(
        gt=0,
        allow_inf_nan=False,
        description="Latest closing price in AED for a stock, or index points for an index.",
    )
    data_date: date = Field(description="Trading date of last_price.")
    daily_returns: list[Rate] = Field(
        default_factory=list,
        max_length=500,
        description="Simple daily returns as decimals (0.01 = +1%), oldest first, "
        "for up to the last 500 trading days.",
    )


class MarketResearch(NexoraModel):
    """Prices and macro series for the run. Market Research agent."""

    assets: list[PriceSeries] = Field(
        default_factory=list,
        description="Candidate assets (ADX and DFM listed stocks).",
    )
    benchmarks: list[PriceSeries] = Field(
        default_factory=list,
        description="Market indices used as benchmarks, in the same shape as assets.",
    )
    inflation_rate: Rate | None = Field(
        default=None,
        description="UAE inflation, annual, as a decimal (0.03 = 3% a year). "
        "None if no source gave it; coverage_gaps then says so.",
    )
    risk_free_rate: Rate | None = Field(
        default=None,
        description="Risk-free interest rate, annual, as a decimal (0.04 = 4% a year). "
        "None if no source gave it; coverage_gaps then says so.",
    )
    coverage_gaps: list[str] = Field(
        default_factory=list,
        description="What Bayanat could not provide, in plain words.",
    )
    evidence: list[Evidence] = Field(
        default_factory=list, description="Source of every fact above."
    )


class Financials(NexoraModel):
    """Company financial statement figures: only from a source that has them, never invented."""

    fiscal_year: int = Field(ge=1900, le=2100, description="Fiscal year the figures cover.")
    revenue: float | None = Field(
        default=None, allow_inf_nan=False, description="Revenue for the year, in AED."
    )
    net_income: float | None = Field(
        default=None,
        allow_inf_nan=False,
        description="Net income for the year, in AED. Negative for a loss.",
    )
    eps: float | None = Field(
        default=None, allow_inf_nan=False, description="Earnings per share, in AED per share."
    )


class IssuerFacts(NexoraModel):
    """What Bayanat says about one company."""

    name: str = Field(min_length=1, description="Company name.")
    sector: str | None = Field(default=None, description="Business sector, if given.")
    listing: str | None = Field(
        default=None,
        description="Exchange and ticker, e.g. 'ADX: ADNOCDIST'. None if not listed.",
    )
    licence_status: str | None = Field(
        default=None,
        description="Licence status from the SCA, e.g. 'licensed' or 'revoked', if given.",
    )
    violations: list[str] = Field(
        default_factory=list,
        description="Each recorded SCA violation or legal action, in plain words with its year.",
    )
    financials: Financials | None = Field(
        default=None,
        description="Financial statement figures, only if a source provides them.",
    )


class FundamentalAnalysis(NexoraModel):
    """Company facts for the candidate issuers. Fundamental Research agent."""

    issuers: list[IssuerFacts] = Field(default_factory=list, description="One entry per company.")
    coverage_gaps: list[str] = Field(
        default_factory=list,
        description="What Bayanat could not provide, in plain words.",
    )
    evidence: list[Evidence] = Field(
        default_factory=list, description="Source of every fact above."
    )


class SentimentItem(NexoraModel):
    """One piece of text scored by FinBERT."""

    headline: str = Field(min_length=1, description="Headline or first line of the text scored.")
    issuer: str | None = Field(default=None, description="Company the text is about, if any.")
    label: Literal["positive", "negative", "neutral"] = Field(description="FinBERT label.")
    score: Probability = Field(description="FinBERT confidence in the label, from 0 to 1.")
    url: str | None = Field(default=None, description="Link to the text.")
    published_at: AwareDatetime | None = Field(
        default=None, description="When the text was published, with time zone (UTC)."
    )


class SentimentEvidence(NexoraModel):
    """Sentiment of announcements about the candidate issuers. News & Sentiment agent."""

    status: Literal["ok", "unavailable"] = Field(
        description="'unavailable' when no text source or no model was reachable; "
        "the critic then notes the gap.",
    )
    items: list[SentimentItem] = Field(default_factory=list, description="Scored texts.")
    evidence: list[Evidence] = Field(default_factory=list, description="Source of every item.")


class DataQualityReport(NexoraModel):
    """Result of the quality gate: dates, currency, missing values and licence notes."""

    passed: bool = Field(description="True if the data is good enough for the risk agent.")
    stale_series: list[str] = Field(
        default_factory=list,
        description="Series older than their freshness limit, "
        "e.g. 'ADX:ADNOCDIST, last 2026-11-30'.",
    )
    missing_values: list[str] = Field(
        default_factory=list, description="Series or fields with missing values."
    )
    currency_issues: list[str] = Field(
        default_factory=list, description="Values not in AED, or with an unclear currency."
    )
    licence_notes: list[str] = Field(
        default_factory=list, description="Licence terms that limit how a dataset may be used."
    )
