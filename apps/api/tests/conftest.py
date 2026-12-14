"""Shared test setup. No test reaches the network: outside services answer from saved fixtures."""

from __future__ import annotations

from pathlib import Path

import httpx
import pytest

from nexora import assumptions
from nexora.config import get_settings
from nexora.data import cma, finbert, newsdata, worldbank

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
    worldbank._series_cache.clear()
    assumptions.clear_cache()
    yield
    worldbank._cache.clear()
    worldbank._series_cache.clear()
    assumptions.clear_cache()


def _no_network(request: httpx.Request) -> httpx.Response:
    return httpx.Response(500, text="tests do not use the network")


@pytest.fixture(autouse=True)
def no_real_keys(monkeypatch):
    """A developer's .env.local keys are never used by tests; news services are offline."""
    for name in (
        "AI_GATEWAY_API_KEY",
        "LLM_API_KEY",
        "LLM_BASE_URL",
        "LLM_MODEL",
        "NEWS_API_KEY",
        "HF_API_TOKEN",
    ):
        monkeypatch.setenv(name, "")  # set but empty, so .env.local cannot fill it in
    monkeypatch.setattr(newsdata, "transport", httpx.MockTransport(_no_network))
    monkeypatch.setattr(finbert, "transport", httpx.MockTransport(_no_network))
    newsdata._cache.clear()
    get_settings.cache_clear()
    yield
    newsdata._cache.clear()
    get_settings.cache_clear()


CMA_FIXTURES = {
    cma.BY_EMIRATE_FILE: "number-of-licensed-companies-by-emirate.xlsx",
    cma.REVOKED_PAGE: "number-of-companies-with-revoked-licenses.html",
}


def cma_fixture(request: httpx.Request) -> httpx.Response:
    """Answers CMA calls from tests/fixtures/cma/ (the real files of 14 December 2026)."""
    name = CMA_FIXTURES.get(str(request.url))
    if name is None:
        return httpx.Response(404, text="no fixture")
    return httpx.Response(200, content=(FIXTURES / "cma" / name).read_bytes())


@pytest.fixture(autouse=True)
def offline_cma(monkeypatch):
    """Every test reads CMA open data from fixtures, with an empty cache."""
    monkeypatch.setattr(cma, "transport", httpx.MockTransport(cma_fixture))
    cma._cache.clear()
    yield
    cma._cache.clear()
