"""Capital Market Authority (CMA, formerly SCA) open data: yearly totals. Part A: Advait.

Bayanat's Real-Time Data page links to five SCA "Graphs and Statistics" pages, now served by
the Capital Market Authority. Checked 14 December 2026 (docs/data-sources.md):

- licensed companies by emirate, 2020-2025: a spreadsheet of yearly counts (read here);
- companies whose licences were revoked, 2020-2025: yearly counts in the page text (read here);
- legal actions and violation classifications: images only, so nothing can be read.

None of them names a company. CMA's open data policy allows reuse and requires citing CMA as
the source. Tests never call the site: tests/conftest.py serves saved fixtures.
"""

from __future__ import annotations

import io
import re
import time
import zipfile
from dataclasses import dataclass
from datetime import UTC, datetime
from xml.etree import ElementTree

import httpx

SITE = "https://www.sca.gov.ae"
PAGES = f"{SITE}/en/open-data/numbers-and-statistics/graphs-and-statistics"
BY_EMIRATE_PAGE = f"{PAGES}/number-of-licensed-companies-by-emirate"
BY_EMIRATE_FILE = f"{SITE}/assets/download/eba6887c/number-of-licensed-companies-by-emirate.aspx"
REVOKED_PAGE = f"{PAGES}/number-of-companies-with-revoked-licenses"
PUBLISHER = "Capital Market Authority (CMA), formerly the Securities and Commodities Authority"
CITATION = "Source: Capital Market Authority (CMA) open data"
TIMEOUT_SECONDS = 20.0
CACHE_SECONDS = 24 * 3600
MAX_BYTES = 2_000_000  # the real files are well under this

# Tests set this to an httpx.MockTransport; None means the real network.
transport: httpx.BaseTransport | None = None

_NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"


class CmaUnavailableError(RuntimeError):
    """The site did not answer, or the data was not in the expected shape."""


@dataclass(frozen=True)
class YearlyCounts:
    dataset: str
    counts: dict[int, int]  # year -> count
    page_url: str
    retrieved_at: datetime

    @property
    def latest_year(self) -> int:
        return max(self.counts)


_cache: dict[str, tuple[float, YearlyCounts]] = {}


def _get(url: str) -> bytes:
    try:
        with httpx.Client(
            timeout=TIMEOUT_SECONDS,
            transport=transport,
            follow_redirects=True,
            headers={"User-Agent": "Mozilla/5.0 (Nexora AI prototype)"},
        ) as client:
            response = client.get(url)
            response.raise_for_status()
    except httpx.HTTPError as exc:
        raise CmaUnavailableError(f"CMA did not answer ({type(exc).__name__})") from exc
    if len(response.content) > MAX_BYTES:
        raise CmaUnavailableError("CMA file is larger than expected")
    return response.content


def _cached(key: str, load) -> YearlyCounts:
    saved = _cache.get(key)
    if saved and time.monotonic() - saved[0] < CACHE_SECONDS:
        return saved[1]
    try:
        value = load()
    except CmaUnavailableError:
        if saved:
            return saved[1]
        raise
    _cache[key] = (time.monotonic(), value)
    return value


def _sheet_rows(data: bytes) -> list[list[str]]:
    """Every row of every sheet of an .xlsx file, as text."""
    try:
        book = zipfile.ZipFile(io.BytesIO(data))
        names = book.namelist()
        shared: list[str] = []
        if "xl/sharedStrings.xml" in names:
            root = ElementTree.fromstring(book.read("xl/sharedStrings.xml"))
            shared = ["".join(t.text or "" for t in si.iter(f"{_NS}t")) for si in root]
        rows: list[list[str]] = []
        for name in sorted(n for n in names if re.fullmatch(r"xl/worksheets/sheet\d+\.xml", n)):
            for row in ElementTree.fromstring(book.read(name)).iter(f"{_NS}row"):
                cells = []
                for cell in row.iter(f"{_NS}c"):
                    value = cell.find(f"{_NS}v")
                    if value is None or value.text is None:
                        continue
                    text = value.text
                    cells.append(shared[int(text)] if cell.get("t") == "s" else text)
                rows.append([c.strip() for c in cells])
        return rows
    except (zipfile.BadZipFile, ElementTree.ParseError, KeyError, IndexError, ValueError) as exc:
        raise CmaUnavailableError("CMA spreadsheet could not be read") from exc


def _licensed_by_emirate() -> YearlyCounts:
    rows = _sheet_rows(_get(BY_EMIRATE_FILE))
    start = next((i for i, r in enumerate(rows) if r and r[0] == "Statement"), None)
    header = rows[start] if start is not None else None
    total = next(
        (r for r in rows[(start or 0) + 1 :] if r and "total" in r[0].lower()),
        None,
    )
    if not header or not total or len(header) != len(total):
        raise CmaUnavailableError("CMA spreadsheet has no English total row")
    try:
        counts = {int(y): int(float(n)) for y, n in zip(header[1:], total[1:], strict=True)}
    except ValueError as exc:
        raise CmaUnavailableError("CMA totals are not numbers") from exc
    return YearlyCounts(
        dataset="The number of licensed companies by emirate",
        counts=counts,
        page_url=BY_EMIRATE_PAGE,
        retrieved_at=datetime.now(UTC),
    )


def _revoked() -> YearlyCounts:
    text = _get(REVOKED_PAGE).decode("utf-8", errors="replace")
    # The page shows e.g. "5 Compines 2025" (sic) for each year.
    found = re.findall(r">\s*(\d{1,4})\s*<[^>]*>?\s*Comp\w*\s*(?:<[^>]*>\s*)*(20\d\d)", text)
    if not found:
        plain = re.sub(r"<[^>]+>", " ", text)
        found = re.findall(r"\b(\d{1,4})\s+Comp\w*\s+(20\d\d)\b", plain)
    if not found:
        raise CmaUnavailableError("CMA page has no yearly revoked-licence counts")
    return YearlyCounts(
        dataset="The number of licensed companies whose licenses were revoked",
        counts={int(year): int(count) for count, year in found},
        page_url=REVOKED_PAGE,
        retrieved_at=datetime.now(UTC),
    )


def licensed_companies() -> YearlyCounts:
    """Total CMA-licensed companies per year (all emirates)."""
    return _cached("licensed", _licensed_by_emirate)


def revoked_licences() -> YearlyCounts:
    """Licensed companies whose licences CMA revoked, per year."""
    return _cached("revoked", _revoked)
