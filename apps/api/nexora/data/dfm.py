"""DFM General Index daily closes, from a file downloaded from the Dubai Financial Market.

Source: DFM's historical data page (``PAGE``), exported by hand and stored unchanged in
``files/``. It is real market data but not a live feed: it changes only when a newer export
replaces the file, and every use carries the date of its last close.
"""

from __future__ import annotations

import csv
from dataclasses import dataclass
from datetime import UTC, date, datetime
from functools import lru_cache
from pathlib import Path

SYMBOL = "DFMGI"
NAME = "DFM General Index, daily closing values"
PUBLISHER = "Dubai Financial Market (DFM)"
PAGE = "https://www.dfm.ae/the-exchange/statistics-reports/historical-data/dfmgi"
FILE = Path(__file__).parent / "files" / "dfmgi_daily_close.csv"


class DfmDataUnavailableError(Exception):
    """The file is missing or cannot be trusted."""


@dataclass(frozen=True)
class DailyCloses:
    days: tuple[date, ...]  # oldest first
    closes: tuple[float, ...]
    read_at: datetime  # when this copy was read; the file itself carries no timestamp

    @property
    def returns(self) -> list[float]:
        return [new / old - 1.0 for old, new in zip(self.closes, self.closes[1:])]


def parse(text: str) -> tuple[tuple[date, ...], tuple[float, ...]]:
    """Dates and closes of an export with ``Date`` and ``DFM Index`` columns, oldest first."""
    rows: dict[date, float] = {}
    try:
        for row in csv.DictReader(text.splitlines()):
            day = date.fromisoformat(row["Date"][:10])
            close = float(row["DFM Index"])
            if not 0 < close < float("inf"):
                raise DfmDataUnavailableError(f"close of {close} on {day}")
            if day in rows:
                raise DfmDataUnavailableError(f"two rows for {day}")
            rows[day] = close
    except (KeyError, ValueError, TypeError) as exc:
        raise DfmDataUnavailableError(f"unexpected file format ({exc!r})") from exc
    if len(rows) < 3:
        raise DfmDataUnavailableError("fewer than three daily closes")
    days = tuple(sorted(rows))
    return days, tuple(rows[day] for day in days)


@lru_cache(maxsize=1)
def daily_closes() -> DailyCloses:
    try:
        text = FILE.read_text(encoding="utf-8-sig")
    except OSError as exc:
        raise DfmDataUnavailableError(f"{FILE.name} cannot be read") from exc
    days, closes = parse(text)
    return DailyCloses(days=days, closes=closes, read_at=datetime.now(UTC))
