"""World Bank connector: UAE annual consumer-price inflation. Part A: Advait.

Bayanat's Real-Time Data page lists "UAE Data – the world bank", which points to
data.worldbank.org/country/AE. The World Bank's Indicators API is open, needs no key, and its
data is licensed CC BY 4.0 (docs/data-sources.md). Tests never call it: tests/conftest.py
replaces the transport with saved fixtures.
"""

from __future__ import annotations

import time
from dataclasses import dataclass
from datetime import UTC, date, datetime

import httpx

API_BASE = "https://api.worldbank.org/v2"
COUNTRY = "ARE"
INFLATION_INDICATOR = "FP.CPI.TOTL.ZG"
INFLATION_NAME = "Inflation, consumer prices (annual %)"
INDICATOR_PAGE = f"https://data.worldbank.org/indicator/{INFLATION_INDICATOR}?locations=AE"
PUBLISHER = "World Bank (World Development Indicators)"
LICENCE = "World Bank data, CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)"
TIMEOUT_SECONDS = 10.0
CACHE_SECONDS = 24 * 3600

# Tests set this to an httpx.MockTransport; None means the real network.
transport: httpx.BaseTransport | None = None


class WorldBankUnavailableError(RuntimeError):
    """The API did not answer, or answered with no usable value."""


@dataclass(frozen=True)
class AnnualValue:
    year: int
    value: float  # as the World Bank publishes it: a percentage, e.g. 1.25 means 1.25%
    last_updated: date | None
    retrieved_at: datetime

    @property
    def as_decimal(self) -> float:
        return self.value / 100.0


# Last good answer per indicator, kept for CACHE_SECONDS and served if the API fails later.
_cache: dict[str, tuple[float, AnnualValue]] = {}


def _client() -> httpx.Client:
    return httpx.Client(base_url=API_BASE, timeout=TIMEOUT_SECONDS, transport=transport)


def _parse(body: object, retrieved_at: datetime) -> AnnualValue:
    """The most recent year with a value, from the API's [meta, rows] JSON."""
    if not isinstance(body, list) or len(body) < 2 or not isinstance(body[1], list):
        raise WorldBankUnavailableError("unexpected World Bank response")
    meta = body[0] if isinstance(body[0], dict) else {}
    rows = [r for r in body[1] if isinstance(r, dict) and r.get("value") is not None]
    if not rows:
        raise WorldBankUnavailableError("the World Bank returned no values")
    latest = max(rows, key=lambda r: int(r["date"]))
    updated = meta.get("lastupdated")
    return AnnualValue(
        year=int(latest["date"]),
        value=float(latest["value"]),
        last_updated=date.fromisoformat(updated) if updated else None,
        retrieved_at=retrieved_at,
    )


def latest_inflation() -> AnnualValue:
    """UAE consumer-price inflation for the latest year the World Bank has published.

    Served from memory for a day; if the API then fails, the last good value is returned.
    Raises WorldBankUnavailableError when there is neither an answer nor a saved value.
    """
    key = INFLATION_INDICATOR
    saved = _cache.get(key)
    if saved and time.monotonic() - saved[0] < CACHE_SECONDS:
        return saved[1]
    try:
        with _client() as client:
            response = client.get(
                f"/country/{COUNTRY}/indicator/{INFLATION_INDICATOR}",
                params={"format": "json", "per_page": 10},
            )
            response.raise_for_status()
            value = _parse(response.json(), datetime.now(UTC))
    except (httpx.HTTPError, ValueError, WorldBankUnavailableError) as exc:
        if saved:
            return saved[1]
        raise WorldBankUnavailableError(str(exc) or type(exc).__name__) from exc
    _cache[key] = (time.monotonic(), value)
    return value


# --- UAE share index, annual returns ------------------------------------------------------

INDEX_INDICATOR = "CM.MKT.INDX.ZG"
INDEX_NAME = "S&P Global Equity Indices (annual % change)"
INDEX_PAGE = f"https://data.worldbank.org/indicator/{INDEX_INDICATOR}?locations={COUNTRY}"


@dataclass(frozen=True)
class AnnualSeries:
    points: tuple[tuple[int, float], ...]  # (year, percentage), oldest first; gaps are skipped
    retrieved_at: datetime


_series_cache: dict[str, tuple[float, AnnualSeries]] = {}


def index_returns() -> AnnualSeries:
    """Yearly price change of the UAE share index (S&P Global BMI, in USD), every year the
    World Bank publishes. The dirham is pegged to the dollar, so the return is the same in AED.
    Dividends are not included.

    Cached and served stale like latest_inflation. Raises WorldBankUnavailableError when there
    is neither an answer nor a saved one.
    """
    saved = _series_cache.get(INDEX_INDICATOR)
    if saved and time.monotonic() - saved[0] < CACHE_SECONDS:
        return saved[1]
    try:
        with _client() as client:
            response = client.get(
                f"/country/{COUNTRY}/indicator/{INDEX_INDICATOR}",
                params={"format": "json", "per_page": 70},
            )
            response.raise_for_status()
            body = response.json()
        if not isinstance(body, list) or len(body) < 2 or not isinstance(body[1], list):
            raise WorldBankUnavailableError("unexpected World Bank response")
        points = tuple(
            sorted(
                (int(row["date"]), float(row["value"]))
                for row in body[1]
                if isinstance(row, dict) and row.get("value") is not None
            )
        )
        if not points:
            raise WorldBankUnavailableError("the World Bank returned no values")
    except (httpx.HTTPError, ValueError, KeyError, TypeError, WorldBankUnavailableError) as exc:
        if saved:
            return saved[1]
        raise WorldBankUnavailableError(str(exc) or type(exc).__name__) from exc
    series = AnnualSeries(points=points, retrieved_at=datetime.now(UTC))
    _series_cache[INDEX_INDICATOR] = (time.monotonic(), series)
    return series
