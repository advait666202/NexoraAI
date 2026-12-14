"""Shared test setup. No test reaches the network: outside services answer from saved fixtures."""

from __future__ import annotations

from pathlib import Path

import httpx
import pytest

from nexora.data import worldbank

FIXTURES = Path(__file__).parent / "fixtures"


def worldbank_fixture(request: httpx.Request) -> httpx.Response:
    """Answers World Bank indicator calls from tests/fixtures/worldbank/<country>_<id>.json."""
    parts = request.url.path.split("/")  # /v2/country/ARE/indicator/FP.CPI.TOTL.ZG
    path = FIXTURES / "worldbank" / f"{parts[3]}_{parts[5]}.json"
    if not path.exists():
        return httpx.Response(404, text="no fixture")
    return httpx.Response(200, content=path.read_bytes())


@pytest.fixture(autouse=True)
def offline_world_bank(monkeypatch):
    """Every test reads the World Bank from fixtures, with an empty cache."""
    monkeypatch.setattr(worldbank, "transport", httpx.MockTransport(worldbank_fixture))
    worldbank._cache.clear()
    yield
    worldbank._cache.clear()
