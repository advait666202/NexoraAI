# API and MCP integration: a step-by-step tutorial

This tutorial takes Nexora AI from "runs on stubs" to "runs on real data", and then adds MCP. Follow it in order: each step ends with a check, and each step is one pull request (branch `a/...`, PR into `main`, wait for the merge).

- **Part 1, external APIs:** the keys, the LLM (Vercel AI Gateway), the Bayanat data layer, the three research agents, FinBERT on Hugging Face, the quality gate, and switching the graph and the frontend off their stand-ins.
- **Part 2, MCP:** the MCP servers we use while building (Playwright, Vercel), and an MCP server inside the Nexora API so Claude (or any MCP client) can call Nexora's read-only tools.

The rules in [Nexora_AI_Tech_Stack.md](Nexora_AI_Tech_Stack.md) still hold at every step: LLMs never do the maths, nothing trades, every figure has an `Evidence` record, a person approves, and no test calls a live service.

---

## 0. Where things stand

| Piece | File | State today |
|---|---|---|
| Settings and keys | [apps/api/nexora/config.py](../apps/api/nexora/config.py) | Done. Reads every key from the environment. |
| LLM client | [apps/api/nexora/llm.py](../apps/api/nexora/llm.py) | Done. Returns placeholder text until `AI_GATEWAY_API_KEY` and `LLM_MODEL` are set. |
| Bayanat connector, cache, resource list | `apps/api/nexora/data/` | **Not built.** Only `quality.py` exists, as a placeholder. |
| Market, Fundamental, News agents | [apps/api/nexora/agents/](../apps/api/nexora/agents/) | **Placeholders** (`...`). The graph uses `agents/stubs.py` when `USE_STUBS=1`. |
| Profiling agent, quality gate | `agents/profiling.py`, `data/quality.py` | **Placeholders.** |
| Risk agent (Alex) | `agents/risk.py` | Built. |
| Portfolio, Critic (Alex) | `agents/portfolio.py`, `agents/critic.py` | Placeholders. Alex's lane: not covered here. |
| Advisor dataset and news tools | [apps/api/nexora/assistant/tools.py](../apps/api/nexora/assistant/tools.py) | Say "not connected yet". |
| Frontend | `apps/web/lib/api/` | Talks to the real API unless `NEXT_PUBLIC_USE_MOCKS=1`. |
| MCP | — | **None.** Playwright MCP is planned for testing only. |

One detail matters for every step below. In [orchestrator/graph.py](../apps/api/nexora/orchestrator/graph.py), `_agent()` returns the **stand-in whenever `USE_STUBS=1` and a stand-in exists**, even after the real agent is built. So when you finish an agent you must also delete its entry from the `stand_ins` dictionary there, or the stub keeps running and hides your work (step 1.8).

---

# Part 1: API integration

## 1.1 Get the keys in place

Every key lives in Vercel (Settings → Environment Variables) and, on your laptop, in `apps/api/.env.local`, which git ignores. `config.py` loads `.env.local` at start-up and never overrides a variable that is already set.

| Variable | Needed for | Where it comes from |
|---|---|---|
| `AI_GATEWAY_API_KEY` | Every LLM call | Vercel dashboard → AI Gateway → API keys |
| `LLM_MODEL` | Every LLM call | Any id from the AI Gateway model list, e.g. `anthropic/claude-sonnet-5-5` |
| `BAYANAT_BASE_URL` | Data layer | `https://bayanat.ae` (the default if empty) |
| `BAYANAT_API_KEY` | Data layer | Leave empty unless a dataset turns out to need one |
| `HF_API_TOKEN` | News & Sentiment | huggingface.co → Settings → Access Tokens (a read token is enough) |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Cache | Added by the Upstash integration (`KV_REST_API_*` also works) |
| `DATABASE_URL`, `GOAL_ENCRYPTION_KEY` | Stores, checkpoints | Neon integration; key made as in `.env.example` |

```bash
vercel link                              # once, choose the Nexora AI project
vercel env pull apps/api/.env.local      # copies the Development values
```

To add one yourself: `vercel env add HF_API_TOKEN development` (repeat for `preview` and `production`).

**Check:** from `apps/api`, with the venv active:

```bash
python -c "from nexora.config import get_settings as g; s=g(); print(s)"
```

`repr()` hides every secret, so this prints the non-secret fields only. Confirm `llm_model` and `bayanat_base_url` look right.

## 1.2 Turn on the LLM (Vercel AI Gateway)

Nothing to build: `llm.py` already calls the gateway's OpenAI-compatible endpoint (`https://ai-gateway.vercel.sh/v1`) with the `openai` SDK. Setting the two variables switches it on.

**Check:**

```bash
python -c "from nexora.llm import complete; print(complete('Say hello in five words.'))"
```

You should get a real sentence, not `[LLM placeholder: ...]`. An `LLMConfigError` means the key is set but `LLM_MODEL` is empty.

How agents should use it: `complete()` to **read, summarise and explain** only. If an agent needs a number, it takes it from the data or from `nexora.engine`, never from the LLM's reply.

## 1.3 Build the Bayanat connector

This is the core of the data layer. Section 3A.4 of the tech stack sets the rules; the code below follows them.

### a) Confirm the API, then write `docs/data-sources.md`

Before writing code, open each dataset's *Resource Information* page on bayanat.ae and note: the resource GUID, the exact query-parameter name in the portal's example code for `GET /api/DatasetResources/GetDatasetResource`, the response format (JSON, CSV, XLSX), how often it updates, and the licence. Fill in the `PENDING` sections of [data-sources.md](data-sources.md). Do not guess the parameter name: copy it from the portal.

### b) The resource list: `apps/api/nexora/data/bayanat_resources.json`

GUIDs live here, never in an agent. One entry per resource:

```json
{
  "adx_prices": {
    "guid": "00000000-0000-0000-0000-000000000000",
    "title": "Real-time market data",
    "publisher": "Abu Dhabi Securities Exchange (ADX)",
    "page_url": "https://bayanat.ae/en/...",
    "format": "json",
    "max_age_hours": 24,
    "licence": "Copy the licence line from the portal"
  }
}
```

### c) The connector: `apps/api/nexora/data/bayanat.py`

`httpx` is already installed (it is in `requirements.txt` for the tests). Since the app now uses it at runtime, move its line up into the Part A section.

```python
"""Bayanat connector: one GET per resource, cached, with the last good copy kept. Part A."""

from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import UTC, datetime
from functools import lru_cache
from pathlib import Path

import httpx

from nexora.config import get_settings
from nexora.data import cache
from nexora.schemas import Evidence

RESOURCE_PATH = "/api/DatasetResources/GetDatasetResource"
GUID_PARAM = "CHANGE_ME"  # Copy the exact name from the portal's example code (step 1.3a).
TIMEOUT_SECONDS = 20.0
RESOURCES_FILE = Path(__file__).with_name("bayanat_resources.json")


class BayanatUnavailableError(RuntimeError):
    """Bayanat did not answer and no earlier copy is cached."""


@dataclass(frozen=True)
class Fetched:
    key: str
    body: str               # raw text; each agent parses its own format
    retrieved_at: datetime  # when this copy was fetched
    stale: bool             # True when Bayanat failed and this is the last good copy


@lru_cache(maxsize=1)
def resources() -> dict[str, dict]:
    return json.loads(RESOURCES_FILE.read_text(encoding="utf-8"))


def fetch(key: str, *, client: httpx.Client | None = None) -> Fetched:
    """Return resource `key`: fresh from cache, else from Bayanat, else the last good copy."""
    meta = resources()[key]
    hit = cache.get_fresh(key, max_age_hours=meta["max_age_hours"])
    if hit is not None:
        return Fetched(key, hit.body, hit.saved_at, stale=False)

    settings = get_settings()
    headers = {"Authorization": f"Bearer {settings.bayanat_api_key}"} if settings.bayanat_api_key else {}
    own_client = client is None
    client = client or httpx.Client(base_url=settings.bayanat_base_url, timeout=TIMEOUT_SECONDS)
    try:
        response = client.get(RESOURCE_PATH, params={GUID_PARAM: meta["guid"]}, headers=headers)
        response.raise_for_status()
    except httpx.HTTPError:
        last = cache.get_last_good(key)
        if last is None:
            raise BayanatUnavailableError(f"Bayanat resource {key!r} is unavailable") from None
        return Fetched(key, last.body, last.saved_at, stale=True)
    finally:
        if own_client:
            client.close()

    now = datetime.now(UTC)
    cache.put(key, response.text, saved_at=now)
    return Fetched(key, response.text, now, stale=False)


def evidence_for(fetched: Fetched, *, source_id: str, claim: str, data_date=None) -> Evidence:
    """The Evidence record for one fact taken from a Bayanat resource."""
    meta = resources()[fetched.key]
    return Evidence(
        source_id=source_id,
        claim=claim,
        source_name=meta["title"],
        publisher=meta["publisher"],
        resource_id=meta["guid"],
        url=meta["page_url"],
        retrieved_at=fetched.retrieved_at,
        data_date=data_date,
    )
```

The `client` argument is there for tests (step 1.4).

### d) The cache: `apps/api/nexora/data/cache.py`

Upstash has a REST API, so `httpx` is enough; no new package. Keep two keys per resource: the latest copy (with an expiry) and the last good copy (no expiry). With no Upstash variables set, fall back to a dictionary in memory so local runs and tests work.

```python
"""Cache for Bayanat responses: Upstash Redis over REST, or memory when it is not configured."""

from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

import httpx

from nexora.config import get_settings

_memory: dict[str, str] = {}


@dataclass(frozen=True)
class Entry:
    body: str
    saved_at: datetime


def _command(*args: str) -> object:
    """Run one Redis command through Upstash's REST API, or against memory."""
    s = get_settings()
    if not (s.upstash_redis_rest_url and s.upstash_redis_rest_token):
        name, key, *rest = args
        if name == "GET":
            return _memory.get(key)
        _memory[key] = rest[0]
        return "OK"
    response = httpx.post(
        s.upstash_redis_rest_url,
        headers={"Authorization": f"Bearer {s.upstash_redis_rest_token}"},
        json=list(args),
        timeout=5.0,
    )
    response.raise_for_status()
    return response.json().get("result")


def _read(key: str) -> Entry | None:
    raw = _command("GET", key)
    if not raw:
        return None
    data = json.loads(raw)
    return Entry(data["body"], datetime.fromisoformat(data["saved_at"]))


def put(key: str, body: str, *, saved_at: datetime) -> None:
    value = json.dumps({"body": body, "saved_at": saved_at.isoformat()})
    _command("SET", f"bayanat:latest:{key}", value)
    _command("SET", f"bayanat:last_good:{key}", value)


def get_fresh(key: str, *, max_age_hours: float) -> Entry | None:
    entry = _read(f"bayanat:latest:{key}")
    if entry and datetime.now(UTC) - entry.saved_at < timedelta(hours=max_age_hours):
        return entry
    return None


def get_last_good(key: str) -> Entry | None:
    return _read(f"bayanat:last_good:{key}")
```

A cache failure must never stop a run: if you want to be strict, wrap the Upstash call in `try/except httpx.HTTPError` and fall through to Bayanat.

## 1.4 Tests with saved fixtures (no live calls)

1. Download one real response per resource **once**, by hand, and save it as `apps/api/tests/fixtures/bayanat/<key>.json` (or `.csv`). Check the licence allows keeping a copy in the repo; if not, trim it to a few rows.
2. In tests, hand `fetch()` an `httpx.Client` built on `httpx.MockTransport`, so no request leaves the machine:

```python
# apps/api/tests/test_data_bayanat.py
from pathlib import Path

import httpx
import pytest

from nexora.data import bayanat, cache

FIXTURES = Path(__file__).parent / "fixtures" / "bayanat"


@pytest.fixture(autouse=True)
def memory_cache(monkeypatch):
    monkeypatch.delenv("UPSTASH_REDIS_REST_URL", raising=False)
    monkeypatch.delenv("KV_REST_API_URL", raising=False)
    cache._memory.clear()


def client_returning(status: int, body: str = "") -> httpx.Client:
    transport = httpx.MockTransport(lambda request: httpx.Response(status, text=body))
    return httpx.Client(base_url="https://bayanat.test", transport=transport)


def test_fetch_reads_the_fixture():
    body = (FIXTURES / "adx_prices.json").read_text(encoding="utf-8")
    fetched = bayanat.fetch("adx_prices", client=client_returning(200, body))
    assert fetched.body == body and not fetched.stale


def test_outage_serves_the_last_good_copy_as_stale():
    bayanat.fetch("adx_prices", client=client_returning(200, "first"))
    cache._memory.pop("bayanat:latest:adx_prices")  # force a refetch
    fetched = bayanat.fetch("adx_prices", client=client_returning(503))
    assert fetched.body == "first" and fetched.stale


def test_outage_with_nothing_cached_raises():
    with pytest.raises(bayanat.BayanatUnavailableError):
        bayanat.fetch("adx_prices", client=client_returning(503))
```

`get_settings()` is cached per process, so a test that changes environment variables should call `get_settings.cache_clear()` first.

**Check:** `pytest` and `ruff check .` pass.

## 1.5 Build the research agents on top

Each agent is a plain function: read `RunState`, call the connector, parse, return its own model with `Evidence` for every fact. Parse each format in the agent (or a small `data/parse_*.py` helper), because only you know each dataset's columns once you have looked at it.

### Market Research: `agents/market.py` → `MarketResearch`

```python
def run_market(state: RunState) -> MarketResearch:
    assets, evidence, gaps = [], [], []
    for key in ("adx_prices", "dfm_prices"):
        try:
            fetched = bayanat.fetch(key)
        except bayanat.BayanatUnavailableError:
            gaps.append(f"{key}: Bayanat unavailable and nothing cached")
            continue
        for symbol, dated_prices in parse_prices(fetched.body).items():   # your parser
            prices = [p for _, p in dated_prices][-501:]
            returns = [prices[i] / prices[i - 1] - 1 for i in range(1, len(prices))]
            last_date = dated_prices[-1][0]
            assets.append(PriceSeries(symbol=symbol, last_price=prices[-1],
                                      data_date=last_date, daily_returns=returns))
            evidence.append(bayanat.evidence_for(
                fetched, source_id=f"market:{symbol}:{last_date}",
                claim=f"{symbol} closed at AED {prices[-1]:,.2f} on {last_date}",
                data_date=last_date))
        if fetched.stale:
            gaps.append(f"{key}: Bayanat did not answer; using the copy from {fetched.retrieved_at:%Y-%m-%d}")
    return MarketResearch(assets=assets, coverage_gaps=gaps, evidence=evidence)
```

Add `inflation_rate` the same way from the Prices and Indices or World Bank resource, with its own evidence. Leave a field `None` and add a coverage gap when the data is not there; never fill it with a guess.

If a "real-time" dataset only gives today's price (no history), the risk agent has nothing to model. Record that as a coverage gap and raise it in `data-sources.md` → *Decisions needed* (the fallback rule in 3A.3 applies).

### Fundamental Research: `agents/fundamental.py` → `FundamentalAnalysis`

Same pattern on the SCA resources: one `IssuerFacts` per company with `listing`, `licence_status` and `violations`, one evidence record per fact. `financials` stays `None`: Bayanat has no financial statements.

### News & Sentiment: `agents/news.py` → `SentimentEvidence` (FinBERT on Hugging Face)

FinBERT runs on Hugging Face, so the bundle never carries PyTorch. Look up the current Inference Providers URL for `ProsusAI/finbert` on the model's page (*Deploy → Inference Providers*) and put it in a constant.

```python
FINBERT_URL = "https://router.huggingface.co/hf-inference/models/ProsusAI/finbert"  # confirm on the model page


def classify(texts: list[str], *, client: httpx.Client | None = None) -> list[tuple[str, float]]:
    """(label, score) for each text. Raises httpx.HTTPError on any failure."""
    token = get_settings().hf_api_token
    client = client or httpx.Client(timeout=30.0)
    response = client.post(FINBERT_URL, headers={"Authorization": f"Bearer {token}"},
                           json={"inputs": texts})
    response.raise_for_status()
    results = []
    for scores in response.json():          # one list of {label, score} per text
        best = max(scores, key=lambda s: s["score"])
        results.append((best["label"].lower(), float(best["score"])))
    return results
```

In `run_news`: if there is no `HF_API_TOKEN`, no text source, or `classify` raises, return `SentimentEvidence(status="unavailable", evidence=[...a record saying why...])` and let the run continue. Hugging Face can return 503 while the model loads: one retry after a short wait is fine, more is not (the whole run has 300 seconds).

### Investor Profiling: `agents/profiling.py`

The stand-in in `stubs.py` already is the real rule (risk band = the person's risk comfort, planning volatility). Move that logic into `profiling.py`, then delete the stand-in.

## 1.6 The quality gate: `data/quality.py`

`check_quality(state)` returns a `DataQualityReport`. Fill it from what the agents already returned:

- `stale_series`: any `PriceSeries` whose `data_date` is older than its resource's `max_age_hours` allows, and every coverage gap that says "using the copy from".
- `missing_values`: assets with fewer than ~250 returns (too short for GARCH; the risk agent falls back).
- `currency_issues`: any price not in AED.
- `licence_notes`: the `licence` line of each resource used.
- `passed`: `False` when there is no usable return series at all.

## 1.7 Connect the advisor tools

In [assistant/tools.py](../apps/api/nexora/assistant/tools.py), the dataset catalogue and `read_news()` say "not connected yet". Once the connector exists, point the catalogue's status at `bayanat.resources()` plus the cache (fresh, stale, or never fetched), and let `read_news()` reuse the News agent's result from the run. Keep them read-only.

## 1.8 Switch the graph from stand-ins to real agents

For each agent you finish, in `_agent()` in [orchestrator/graph.py](../apps/api/nexora/orchestrator/graph.py):

1. Delete its line from `stand_ins` (and its function from `stubs.py`, if nothing else uses it).
2. Run `pytest`: the orchestrator tests use `USE_STUBS=1` and monkeypatch `stubs.*`, so update any test that patched the stand-in you removed to patch the real agent or the connector instead.

When every agent of yours is real, `USE_STUBS` only covers the quality gate (the critic is real now). Once that lands too, remove `USE_STUBS` from `.env.local` and Vercel.

## 1.9 The frontend on the real API

The frontend already calls the relative path `/api/v1/...`, so every preview talks to its own backend. It uses mocks only when `NEXT_PUBLIC_USE_MOCKS=1`. `apps/web/` is Zedan's lane: open a `[for B]` issue asking him to remove `NEXT_PUBLIC_USE_MOCKS` from Vercel's Preview and Production environments and to re-run the Playwright check on the next preview.

## 1.10 End-to-end check

```bash
vercel dev
```

1. http://localhost:3000 shows `API health: ok`.
2. Start a run from Setup. It should reach Review with evidence records whose publisher is ADX, DFM or SCA, not `Nexora AI (development stub)`.
3. `GET /api/v1/runs/{run_id}/evidence` lists Bayanat GUIDs in `resource_id`.
4. Turn your network off, start another run: it still completes, with stale-data notes from the cache.

---

# Part 2: MCP integration

MCP (Model Context Protocol) lets an AI client such as Claude call tools that a server exposes. Nexora uses it two ways:

1. **As a developer:** MCP servers that help us build and test (Playwright, Vercel). Nothing in the repo changes.
2. **As a product feature:** an MCP server **inside** the Nexora API, so Claude can call Nexora's own read-only tools (plan preview, run status, evidence).

## 2.1 Developer MCP servers (Claude Code)

```bash
# Playwright: drives a real browser for the end-to-end checks in TESTING.md
claude mcp add playwright -- npx @playwright/mcp@latest

# Vercel: deployments, build logs, runtime logs, env vars (asks you to sign in the first time)
claude mcp add --transport http vercel https://mcp.vercel.com

claude mcp list          # check both are connected
```

Add `--scope project` to write them into a committed `.mcp.json` so the whole team gets the same servers. Never put a token in that file.

Typical uses: "open the preview URL from PR #30 and run setup → run → review → approve" (Playwright); "why did the last preview build fail?" (Vercel).

## 2.2 A Nexora MCP server in the API

The official Python SDK (`mcp`) ships **FastMCP**, which turns plain functions into MCP tools and serves them over *Streamable HTTP*. That transport works on Vercel Functions when the server is **stateless** (no session kept between requests).

### a) Add the package

Add `mcp` to the Part A section of `requirements.txt`, pinned to the current release from PyPI, then:

```bash
uv pip install --python .venv -r requirements.txt
```

Read the README of the version you installed: the code below is the FastMCP API, and the SDK changes quickly.

### b) The server: `apps/api/nexora/mcp_server.py`

Expose **read-only** tools only. No tool starts a trade (there is no trade code anywhere), and no tool records a decision: approval stays a person's click in the web app.

```python
"""Nexora's MCP server: read-only tools over the engine and stored runs. Part A."""

from __future__ import annotations

from mcp.server.fastmcp import FastMCP

from nexora.orchestrator import RunNotFoundError, get_run, list_evidence
from nexora.plan import preview_plan
from nexora.schemas import Goal

mcp = FastMCP(
    "Nexora AI",
    instructions="Decision support only: these tools read plans and evidence and never trade. "
    "Every figure comes from the Nexora engine; quote it with its evidence.",
    stateless_http=True,       # Vercel: no session state between requests
    json_response=True,        # plain JSON replies, no long-lived stream
    streamable_http_path="/",  # we mount the app at /api/v1/mcp
)


@mcp.tool()
def plan_preview(goal: Goal) -> dict:
    """TVM figures and a seeded 10,000-path Monte Carlo for a savings goal (AED, decimals)."""
    return preview_plan(goal).model_dump(mode="json")


@mcp.tool()
def run_status(run_id: str) -> dict:
    """The current stage, step statuses and filled results of an agent run."""
    try:
        return get_run(run_id).model_dump(mode="json")
    except RunNotFoundError:
        return {"error": f"No run with id {run_id}"}


@mcp.tool()
def run_evidence(run_id: str) -> list[dict]:
    """Every evidence record of a run: source, publisher, Bayanat GUID, URL, dates."""
    return [e.model_dump(mode="json") for e in list_evidence(run_id)]
```

Because the tools take and return the shared Pydantic models, the MCP schema matches `nexora/schemas/` with no extra work.

### c) Mount it in `apps/api/main.py`

FastAPI does not run a mounted app's start-up, so the MCP session manager has to start in the main app's lifespan:

```python
import contextlib

from nexora.mcp_server import mcp


@contextlib.asynccontextmanager
async def lifespan(app: FastAPI):
    async with mcp.session_manager.run():
        yield


app = FastAPI(
    title="Nexora AI API",
    ...,                 # the arguments already there
    lifespan=lifespan,
)
...
app.include_router(router)
app.mount(f"{API_PREFIX}/mcp", mcp.streamable_http_app())
```

`vercel.json` already sends every `/api/v1/...` request to the API service, so the server is at `/api/v1/mcp/` (with the trailing slash) locally, on every preview and in production. No `vercel.json` change.

### d) Protect it before production

Previews sit behind Vercel's deployment protection. Production does not, and `run_status` returns a person's goal figures. Before production, require a token: add `MCP_TOKEN` to `config.py` and Vercel, and wrap the mounted app in a small ASGI middleware that returns 401 unless the request has `Authorization: Bearer <MCP_TOKEN>`. Keep the comparison constant-time (`hmac.compare_digest`).

### e) Test it

Unit tests call the tool functions directly (they are plain functions), with `USE_STUBS=1` and the in-memory store, the same way `tests/test_orchestrator.py` does. Add one HTTP test with FastAPI's `TestClient` that posts an MCP `initialize` request to `/api/v1/mcp/` and gets a 200, so a broken mount fails CI. Use `with TestClient(app) as client:` so the lifespan runs.

By hand, with the MCP Inspector:

```bash
vercel dev
npx @modelcontextprotocol/inspector
# Transport: Streamable HTTP, URL: http://localhost:3000/api/v1/mcp/
```

List the tools, call `plan_preview` with the base-case goal (AED 50,000 today, AED 2,500 a month, AED 1,000,000 in 20 years) and check the figures match section 6.1 of the tech stack.

### f) Use it from Claude

```bash
claude mcp add --transport http nexora http://localhost:3000/api/v1/mcp/
# preview or production:
claude mcp add --transport http nexora https://<deployment-url>/api/v1/mcp/ \
  --header "Authorization: Bearer $MCP_TOKEN"
```

Then ask: "Preview a plan for AED 1,000,000 in 20 years with AED 50,000 saved and AED 2,500 a month, and show the evidence."

### Optional: agents that call MCP tools

The agents could also use outside MCP servers (for example a news server) as data sources. Do not start there: every source still needs an `Evidence` record, a fixture for tests, and Advait's approval under the fallback rule (3A.3). Prefer a plain connector like `bayanat.py`; reach for MCP only when a source is offered *only* as an MCP server.

---

## 3. Order of pull requests

| # | Branch | What | Check |
|---|---|---|---|
| 1 | `a/data-sources` | Confirm datasets; fill `docs/data-sources.md`; `bayanat_resources.json` | Every resource has a GUID, format and licence |
| 2 | `a/bayanat-connector` | `data/bayanat.py`, `data/cache.py`, fixtures, tests | `pytest`, outage test serves stale copy |
| 3 | `a/market-agent` | Market agent; remove its stand-in | Run reaches Review with ADX/DFM evidence |
| 4 | `a/fundamental-agent` | Fundamental agent; remove its stand-in | SCA evidence in the run |
| 5 | `a/profiling-quality` | Real profiling and quality gate; remove stand-ins | Gate flags a stale fixture |
| 6 | `a/news-agent` | FinBERT news agent | Works, and returns `unavailable` without a token |
| 7 | `a/advisor-data-tools` | Advisor catalogue and news connected | Advisor shows dataset status |
| 8 | `a/mcp-server` | `mcp_server.py`, mount, token check, tests | Inspector lists 3 tools; base case matches |
| — | `[for B]` issue | Frontend off mocks on Preview and Production | Playwright run on the preview |

Each PR: `ruff check .` and `pytest` pass, no key in the diff, a Vercel preview link in the description.

---

*Decision support only. Not regulated financial advice. The prototype never executes trades.*
