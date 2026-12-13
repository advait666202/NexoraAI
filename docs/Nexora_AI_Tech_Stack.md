# Nexora AI: Prototype Tech Stack and Build Plan

- **Project:** Nexora AI, a multi-agent investment intelligence platform
- **Repository:** https://github.com/advait666202/NexoraAI.git
- **Repository owner:** Advait Dalvi (GitHub: `advait666202`), the only person who merges into `main`
- **Build team:** three people, one shared GitHub repository, three separate lanes: Advait (platform and Bayanat data), Zedan (frontend), Alex (quant engine, strategy and critic)
- **Data source:** Bayanat (bayanat.ae), the UAE government open data portal
- **Testing:** pytest for the backend, Playwright MCP for the frontend and end-to-end checks
- **Deployment:** Vercel (one project, frontend and backend deployed together)
- **Prototype due:** 15 December 2026

---

## 1. What we are building

The prototype follows the agent workflow we designed:

1. **Investor** enters a goal (amount, horizon, savings today, monthly saving, risk comfort).
2. **Orchestrator** (LangGraph) creates the shared state and runs the agents.
3. **Investor Profiling** validates the inputs.
4. **Market Research, Fundamental Research and News & Sentiment** run in parallel, using Bayanat datasets.
5. **Quality gate** checks dates, currency, missing values and licence notes.
6. **Quantitative Risk** computes volatility, drawdown, CVaR and the Monte Carlo goal probability.
7. **Portfolio Strategy** builds constrained allocation options and tests each against the goal.
8. **Validation & Critic** checks every claim against the evidence store and re-checks the maths. It may request **one** revision.
9. **Human review** pauses the run until a person approves or asks for changes.
10. **Report** is delivered with every figure's source and assumptions.

Four rules hold everywhere in the code:

| Rule | What it means in code |
|---|---|
| LLMs never do the maths | Every number comes from the TVM engine (Python). LLMs only read, summarise and explain. |
| No agent can trade | There is no broker connection and no order endpoint anywhere in the repo. |
| Every figure is sourced | Every claim is saved with a `source_id`, URL and retrieval time in the evidence store. |
| A person approves | The graph stops at an interrupt before the report is saved. |

---

## 2. Tech stack at a glance

| Layer | Technology | Why |
|---|---|---|
| Frontend | **Next.js** (App Router) + **TypeScript** | First-class on Vercel. Everything about design, styling, UI libraries and charts is decided by Zedan in his own design session. This document does not prescribe it. |
| Backend API | **Python 3.12** + **FastAPI** + **Pydantic v2** | Runs natively on Vercel; Pydantic gives typed schemas for every agent output. |
| Agent orchestration | **LangGraph** (Python) + `langgraph-checkpoint-postgres` | State graph, parallel branches, bounded retry, and `interrupt()` for human approval. |
| LLM access | **Vercel AI Gateway** (OpenAI-compatible endpoint, `openai` Python SDK) | One key, any model, usage dashboard, easy model swap. |
| Financial sentiment | **FinBERT** (`ProsusAI/finbert`) through the **Hugging Face Inference API** | Keeps PyTorch out of our deployment bundle. |
| Maths engine | **NumPy, SciPy, pandas** | Deterministic TVM, scenarios, Monte Carlo. |
| Volatility model | **arch** (GARCH(1,1)), **statsmodels** | Forward-looking volatility for the risk agent. |
| Optimiser | **CVXPY** | Constrained allocation for Portfolio Strategy. |
| **Data source** | **Bayanat** (bayanat.ae), UAE government open data portal | Official UAE datasets, read through its resource API. See section 3A. |
| App database | **Neon Postgres** (Vercel Marketplace) | Consent store, evidence store, audit trail, LangGraph checkpoints. It holds our own app data only; market data comes from Bayanat. |
| Cache | **Upstash Redis** (Vercel Marketplace) | Caches Bayanat responses, so a slow or unavailable dataset does not stop a run. |
| Backend testing | **pytest** | Every engine function, connector and agent gets a test, using saved fixtures. |
| Frontend and end-to-end testing | **Playwright MCP** | Zedan activates the Playwright skill in Claude Code, which drives a real browser against `vercel dev` and the Vercel preview URL. |
| Code quality | **ruff** (Python), **ESLint + Prettier** (TypeScript) | Same style for all three of us. |
| CI | **GitHub Actions** | Runs lint, pytest and the web build on every pull request. |
| Hosting | **Vercel** with **Vercel Services** | Next.js and FastAPI ship as one deployment with one URL. |

---

## 3. Deployment on Vercel

### 3.1 How it is deployed

We use **Vercel Services** (currently in Beta on all plans). It lets one Vercel project hold two services, which build separately but deploy together:

- `web`: the Next.js app in `apps/web`
- `api`: the FastAPI app in `apps/api`

Every pull request gets its own **preview URL** with both services in sync. Merging to `main` deploys to **production**.

### 3.2 `vercel.json` (repository root)

```json
{
  "services": {
    "web": {
      "root": "apps/web"
    },
    "api": {
      "root": "apps/api",
      "entrypoint": "main:app"
    }
  },
  "rewrites": [
    { "source": "/api/v1/(.*)", "destination": { "service": "api" } },
    { "source": "/(.*)", "destination": { "service": "web" } }
  ]
}
```

- Everything under `/api/v1/...` goes to FastAPI. Everything else goes to Next.js.
- FastAPI receives the full path, so all its routes are mounted under the `/api/v1` prefix.
- The frontend always calls the **relative** path `/api/v1/...`, so every preview calls its own backend.

### 3.3 Vercel limits we designed around

| Limit | Value | How we handle it |
|---|---|---|
| Function timeout | 300 seconds by default | One full agent run must finish in under 4 minutes. Cache data; keep Monte Carlo vectorised. |
| Function bundle size | Up to 5 GB on Fluid Compute (Beta) | Enough for pandas, SciPy, arch and CVXPY. FinBERT runs on Hugging Face, not in our bundle. |
| Request and response body | 4.5 MB | Responses are JSON summaries, never raw datasets. |
| Python version | 3.12, 3.13 or 3.14 | We pin 3.12. |

If a run ever needs longer than 300 seconds, the fallback is to move the run into Vercel Workflow or Vercel Queues. We do not need this for the prototype.

### 3.4 One-time setup (Advait, as owner)

1. Import the GitHub repository into Vercel (**Add New → Project**).
2. Add **Neon Postgres** and **Upstash Redis** from **Storage / Marketplace**. Vercel adds their connection variables to the project.
3. Create an **AI Gateway** API key in the Vercel dashboard.
4. Add the remaining variables under **Settings → Environment Variables** for Production, Preview and Development.
5. Invite the two teammates to the Vercel project, or share the preview links with them.

> Check before the first preview: on the free Hobby plan, Vercel can block deployments of commits written by collaborators in a **private** repository. If teammates' pull requests show "blocked", either make the repository public, start a Pro trial, or have Advait merge their pull requests so the deployment comes from an owner commit.

### 3.5 Environment variables

All keys live in Vercel and in each person's local `.env` file. **Never commit a key.** `.env` and `.env.local` are listed in `.gitignore`; only `.env.example` (names, no values) is committed.

| Variable | Used by | Where to get it |
|---|---|---|
| `AI_GATEWAY_API_KEY` | All LLM calls | Vercel dashboard → AI Gateway |
| `LLM_MODEL` | All LLM calls | Any model from the AI Gateway model list |
| `BAYANAT_BASE_URL` | Data layer | `https://bayanat.ae` |
| `BAYANAT_API_KEY` | Data layer | Leave empty. Only fill it in if a dataset turns out to need one (the portal's example does not show a key). |
| `HF_API_TOKEN` | News & Sentiment | huggingface.co → Settings → Access Tokens |
| `DATABASE_URL` | Stores, checkpoints | Added by the Neon integration |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Cache | Added by the Upstash integration (check the exact names in Vercel and map them in `config.py`) |
| `USE_STUBS` | Local development | `1` to run the graph with stub agents |
| `NEXT_PUBLIC_USE_MOCKS` | Frontend | `1` to run the frontend on mock data while the backend is unfinished. Safe to show in the browser. |
| `ENABLE_FALLBACK_SOURCES` | Data layer | `0` by default. `1` only with Advait's approval (see 3A.3). |

Locally, each person runs `vercel env pull` to copy the shared development values into their own `.env.local`.

---

## 3A. Data source: Bayanat

### 3A.1 What it is

Bayanat is the UAE government's open data portal. Its documented API call is a GET request to `/api/DatasetResources/GetDatasetResource` that takes a **resource GUID**, found on each resource's *Resource Information* page. The portal's example shows no API key. Confirm the exact parameter name from the example code on the portal.

### 3A.2 Datasets we plan to use

These come from the portal's Real-Time Data page (https://bayanat.ae/en/Real-Time-Data), plus its Economy category. **The page gives only titles and links.** Update frequency, format, key requirements and licence are not stated there, so Advait must confirm each one (the first task of the data lane) and write the findings in `docs/data-sources.md`.

| Dataset | Publisher | Used by | What it gives Nexora |
|---|---|---|---|
| Real-time market data | Abu Dhabi Securities Exchange (ADX) | Market Research, Risk | UAE stock prices |
| Real-time market data | Dubai Financial Market (DFM) | Market Research, Risk | UAE stock prices |
| Licensed companies (by classification, emirate, total), revoked licences, legal actions, violations 2020 to 2025 | Securities and Commodities Authority (SCA) | Fundamental Research, Critic | Regulatory evidence about a company |
| UAE Market Intelligence | Ministry of Economy | Market Research | Economic context |
| UAE data | World Bank | Market Research | Inflation and other macro series |
| Prices and Indices, Money and Banking, National Accounts | Bayanat Economy category | Market Research | Inflation, rates and national figures, if available |

### 3A.3 Known gaps and the fallback rule

The pages we have read do **not** list a news dataset, and they do not list company financial statements (revenue, net income, EPS). So:

- **News & Sentiment** works on any text a Bayanat resource provides (for example regulator or exchange announcements). If none exists, it returns an `unavailable` status, and the critic notes the gap.
- **Fundamental Research** reports the company facts Bayanat actually provides (listing, sector, licence status, violations). It never invents financials.
- **Fallback sources** (Alpha Vantage, Financial Modeling Prep, FRED, SEC EDGAR) are **off by default**. They are used only for a field Bayanat cannot provide, only after Advait approves it in the pull request, and only when `ENABLE_FALLBACK_SOURCES=1`. Each one needs its own key, added by Advait to Vercel.

### 3A.4 Rules for every Bayanat call

- Look up the resource GUID in `apps/api/nexora/data/bayanat_resources.json` (a non-secret file Advait maintains). Never hard-code a GUID in an agent.
- Cache every response, and keep the **last good response with its date** so a slow or unavailable dataset shows as stale data, not an error.
- Every fact returned carries an `Evidence` record with the resource GUID, dataset title, publisher, retrieval time and data date.
- Tests use saved fixtures. No test calls Bayanat live.

---

## 4. Repository structure and ownership

Each file and folder has exactly **one** lane. `A` is Advait, `B` is Zedan (Teammate 2), `C` is Alex (Teammate 3).

```
NexoraAI/
├── vercel.json                         A
├── .env.example                        A
├── .gitignore                          A
├── README.md                           A
├── .github/
│   ├── CODEOWNERS                      A
│   ├── pull_request_template.md        A
│   └── workflows/ci.yml                A
├── docs/
│   ├── Nexora_AI_Tech_Stack.md         A  (this document; every prompt reads it)
│   ├── Nexora_AI_Tech_Stack.pdf        A  (same content, for sharing)
│   ├── api-examples.md                 A  sample request and response for every route
│   └── data-sources.md                 A  what each Bayanat dataset really provides
├── apps/
│   ├── web/                            B  frontend, all of it (Zedan only)
│   └── api/
│       ├── main.py                     A  FastAPI app, routes under /api/v1
│       ├── requirements.txt            A  marked sections: Part A (Advait), Part C (Alex)
│       ├── nexora/
│       │   ├── config.py               A  reads environment variables
│       │   ├── schemas/                A  shared Pydantic contracts
│       │   ├── llm.py                  A  AI Gateway client
│       │   ├── store/                  A  db, consent store, evidence store, audit trail
│       │   ├── orchestrator/           A  LangGraph graph, quality-gate node, interrupt
│       │   ├── agents/
│       │   │   ├── profiling.py        A
│       │   │   ├── stubs.py            A  fake agents for USE_STUBS=1
│       │   │   ├── market.py           A
│       │   │   ├── fundamental.py      A
│       │   │   ├── news.py             A
│       │   │   ├── risk.py             C
│       │   │   ├── portfolio.py        C
│       │   │   └── critic.py           C
│       │   ├── data/                   A  Bayanat connectors, cache, quality checks, bayanat_resources.json
│       │   └── engine/                 C  TVM, Monte Carlo, GARCH, risk metrics, optimiser
│       └── tests/
│           ├── test_orchestrator.py    A
│           ├── test_api_*.py           A
│           ├── fixtures/               A  saved Bayanat responses (no live calls in tests)
│           ├── test_data_*.py          A
│           ├── test_agents_research.py A
│           ├── test_engine_*.py        C
│           └── test_agents_quant.py    C
```

The frontend has its own tests and notes inside `apps/web/` (for example `apps/web/TESTING.md`); they belong to Zedan's lane.

**Rule:** you only edit paths in your own lane. Changes to `nexora/schemas/` need agreement from all three, because everyone depends on them, and only Advait writes them. Whoever writes a change, Advait is the one who merges it.

### 4.1 `.github/CODEOWNERS`

Advait is the only code owner, so every pull request needs his review.

```
*    @advait666202
```

Folder ownership in the tree above decides **who writes** each part. CODEOWNERS decides **who approves**, and that is always Advait.

### 4.2 Keeping the lanes separate

| If you are... | You may edit | You must not edit |
|---|---|---|
| **A: Advait** (platform and Bayanat data) | Root files, `.github/`, `docs/`, `apps/api/main.py`, `nexora/` except the C paths, `nexora/data/`, `agents/market.py`, `fundamental.py`, `news.py`, `profiling.py`, `stubs.py`, the A tests and fixtures, and the Part A section of `requirements.txt` | `apps/web/`, `nexora/engine/`, `agents/risk.py`, `portfolio.py`, `critic.py`, the C tests |
| **B: Zedan** (frontend) | Everything in `apps/web/` and nothing else | Anything in `apps/api/`, `docs/`, `.github/`, `vercel.json`, root files |
| **C: Alex** (quant, strategy, critic) | `nexora/engine/`, `agents/risk.py`, `portfolio.py`, `critic.py`, the C tests, and **only the Part C section** of `requirements.txt` | Everything else, including `schemas/`, `apps/web/`, the A files |

**If you need something from another lane**, do not edit their files. Open a GitHub issue titled `[for A]`, `[for B]` or `[for C]` and describe what you need and which function, route or field it affects. They make the change in their own lane.

**Nobody except Zedan touches `apps/web/`.** Advait and Alex do not write frontend files. Zedan makes every design decision himself, with his own skills and brief. Nothing about design (colours, fonts, layout, libraries, charts) is prescribed in this document or in anyone's instructions.

---

## 5. Git workflow (one repository, three people)

1. **Only Advait merges into `main`.** Nobody pushes to `main` directly, and nobody merges their own pull request. Advait's own work also goes through pull requests.
2. **`main` is protected.** Advait sets this in GitHub → Settings → Branches (or Rules): require a pull request, require one approval, require review from Code Owners, require the CI check to pass, block force pushes and deletion. As the owner, Advait keeps the right to bypass the approval for his own pull requests. (Branch protection on a **private** repository needs GitHub Pro, which is free with the GitHub Student Developer Pack.)
3. **One branch per task**, named by lane: `a/orchestrator-graph`, `a/data-bayanat-connector`, `b/ui-setup-screen`, `c/monte-carlo`.
4. **Small pull requests**, merged often. Pull `main` into your branch before opening a pull request.
5. **Every pull request** must pass `ruff`, `pytest` and the web build, and must show a Vercel preview link. Frontend pull requests also carry Playwright MCP screenshots of the flow. Before merging, Advait opens the preview and checks it.
6. **Advait reviews and merges every pull request.** For pull requests that touch `schemas/`, Advait merges only after all three have agreed in the pull request comments.
7. **No secrets in commits.** If a key is ever pushed, rotate it immediately; deleting the commit is not enough.

### 5.1 Commit message style

```
feat(engine): add 10,000-path Monte Carlo with seed
fix(data): cache Bayanat responses and keep the last good copy
feat(web): setup screen with live preview numbers
test(orchestrator): approval interrupt resumes the run
```

---

## 6. The shared contracts (agree these first)

Everything connects through these Pydantic models in `nexora/schemas/`. Advait creates them on day one; Zedan and Alex review them before writing their parts. Zedan builds the frontend's TypeScript types from the same field names.

| Schema | Produced by | Main fields |
|---|---|---|
| `Goal` | Frontend (Zedan) | `goal_type` (`retirement` / `education` / `investments` / `business_expansion` / `emergency_fund` / `equipment_purchase`), `target_amount`, `years`, `current_savings`, `monthly_saving`, `risk_comfort` (`cautious` / `balanced` / `bold`), `exclusions` |
| `InvestorProfile` | Profiling (A) | `goal`, `risk_band`, `volatility_assumption`, `currency="AED"`, `missing_fields` |
| `Evidence` | Every agent | `source_id`, `claim`, `source_name`, `publisher`, `resource_id` (Bayanat GUID, when applicable), `url`, `retrieved_at`, `data_date` |
| `MarketResearch` | Market (A) | `assets[]` with `symbol`, `last_price`, `data_date`, `daily_returns` (up to the last 500 trading days); `benchmarks`, `inflation_rate`, `risk_free_rate`, `coverage_gaps`, `evidence[]` |
| `FundamentalAnalysis` | Fundamentals (A) | `issuers[]` with `name`, `sector`, `listing`, `licence_status`, `violations`, optional `financials`; `coverage_gaps`; `evidence[]` |
| `SentimentEvidence` | News (A) | `status` (`ok` / `unavailable`), `items[]` with `headline`, `issuer`, `label`, `score`, `url`, `published_at`; `evidence[]` |
| `DataQualityReport` | Quality gate (A) | `passed`, `stale_series[]`, `missing_values[]`, `currency_issues[]`, `licence_notes[]` |
| `RiskMetrics` | Risk (C) | `annual_volatility`, `garch_volatility`, `volatility_used`, `max_drawdown`, `cvar_95`, `p_goal_nominal`, `p_goal_real`, `percentiles` (10/25/50/75/90 by year), `fallback_note`; `var_1y_95`, `cvar_1y_95`; `volatility_model` (`model`, `fallback`, `fallback_reason`, `series`, `observations`, `fit_end`, `current_volatility`, `long_run_volatility`, `conditional_years`, `persistence`, `degrees_of_freedom`, `evidence[]`); `baseline` (the constant-volatility `MonteCarloResult`) |
| `MonteCarloResult` | Engine (C) | `p_goal_nominal`, `p_goal_real`, `mean_real`, `median_real`, `percentiles_by_year` |
| `StrategyCandidates` | Portfolio (C) | `options[]` with `name`, `weights`, `expected_return`, `volatility`, `p_goal_real`, `median_real_value`; `saving_options[]`; `benchmark` |
| `ValidationReport` | Critic (C) | `passed`, `issues[]` (`type`, `detail`, `agent_to_rerun`), `revision_requested` |
| `RunState` | Orchestrator (A) | every model above, plus `run_id`, `stage`, `revision_count` (maximum 1), `approval` |

### 6.1 Function signatures (so parts can be built in parallel)

Every agent is one plain function. It reads the `RunState` and returns only its own model. The orchestrator writes the result into the state.

```python
# agents (A = Advait, C = Alex)
def run_profiling(state: RunState) -> InvestorProfile: ...            # A
def run_market(state: RunState) -> MarketResearch: ...                # A
def run_fundamental(state: RunState) -> FundamentalAnalysis: ...      # A
def run_news(state: RunState) -> SentimentEvidence: ...               # A
def check_quality(state: RunState) -> DataQualityReport: ...          # A (called by the gate node)
def run_risk(state: RunState) -> RiskMetrics: ...                     # C
def run_portfolio(state: RunState) -> StrategyCandidates: ...         # C
def run_critic(state: RunState) -> ValidationReport: ...              # C

# engine (C), also used by POST /api/v1/plan/preview
def future_value(pv: float, monthly: float, annual_rate: float, years: int) -> float: ...
def real_value(nominal: float, inflation: float, years: float) -> float: ...
def required_monthly_saving(goal_real: float, pv: float, annual_rate: float,
                            inflation: float, years: int) -> float: ...
def simulate(pv: float, monthly: float, annual_rate: float, inflation: float,
             years: int, volatility: float, goal: float,
             paths: int = 10_000, seed: int = 42) -> MonteCarloResult: ...
```

Rates are decimals (`0.08`, not `8`). Money is in AED. Years are whole years unless stated.

**Base-case test values** (from our interim report; tests must reproduce these):

| Input | Value | Expected output |
|---|---|---|
| Savings today | AED 50,000 | Nominal value after 20 years: **AED 1,718,891** |
| Monthly saving | AED 2,500 | Value in today's money: **AED 951,708** |
| Return | 8% a year, monthly compounding | Monthly saving needed for the goal: **AED 2,648** |
| Inflation | 3% | Monte Carlo, 10,000 paths, seed 42, volatility 15%: P(real goal) about **36%** |
| Goal / horizon | AED 1,000,000 / 20 years | Nominal goal reached in about **year 14.8** |

---

## 7. API endpoints

All routes live in `apps/api/main.py` under `/api/v1`. Advait writes the routes, and `docs/api-examples.md` shows a sample request and response for each one. Zedan builds the frontend against these examples.

| Method and path | Owner | What it does |
|---|---|---|
| `GET /api/v1/health` | A | Returns `ok` and the app version. |
| `POST /api/v1/plan/preview` | A (route), C (engine) | Instant TVM and Monte Carlo for the setup inputs. No agents, no LLM. |
| `POST /api/v1/runs` | A | Starts a full agent run for a `Goal`. Runs the graph until the approval interrupt. Returns `run_id`. |
| `GET /api/v1/runs/{run_id}` | A | Current stage, step statuses, and the filled parts of `RunState`. The frontend polls this. |
| `POST /api/v1/runs/{run_id}/decision` | A | Body `{"decision": "approve" \| "changes", "note": "..."}`. Resumes the graph. |
| `GET /api/v1/runs/{run_id}/report` | A | Final report JSON with every figure's evidence. |
| `GET /api/v1/runs/{run_id}/evidence` | A | All evidence records for the run. |

---

## 8. Work split: three lanes

| Part | Person | One-line scope |
|---|---|---|
| **A** | **Advait** (repository owner) | Platform, orchestrator, API, and the Bayanat data layer with the research agents |
| **B** | **Zedan** (Teammate 2) | The whole frontend: design and build, in `apps/web/` |
| **C** | **Alex** (Teammate 3) | Quant engine, risk, portfolio strategy and the critic |

### Part A: Platform and Bayanat data (Advait, repository owner)

**A1, platform** (root files and `apps/api/` outside the C paths):

- Repository skeleton, `vercel.json`, CI, CODEOWNERS, `.env.example`, branch protection checklist.
- Vercel project, Neon and Upstash integrations, AI Gateway key, environment variables.
- Shared Pydantic schemas (`nexora/schemas/`).
- Database tables: consent store, evidence store, audit trail, LangGraph checkpoints.
- `llm.py`: one AI Gateway client used by every agent.
- LangGraph orchestrator: parallel research branch, quality-gate node, risk → portfolio → critic, one bounded revision, `interrupt()` at human review, report node.
- Investor Profiling agent and the stub agents.
- All FastAPI routes and `docs/api-examples.md`.
- A bare Next.js starter in `apps/web/`, handed to Zedan once the repository exists; after that the folder is his.
- Final integration, production deploy, demo script.

**A2, Bayanat data layer and research agents** (`nexora/data/`, three agents, their tests):

- Check what each Bayanat dataset really provides (format, update frequency, live or not, key and licence) and record it in `docs/data-sources.md`.
- Bayanat connectors with caching, last-good-copy storage and rate-limit handling, and the `bayanat_resources.json` list of resource GUIDs.
- Quality checks used by the gate: UTC timestamps, freshness limits, missing values, currency, licence notes.
- Market Research agent → `MarketResearch` (ADX and DFM prices, inflation and macro series).
- Fundamental Research agent → `FundamentalAnalysis` (SCA and exchange company facts).
- News & Sentiment agent (FinBERT through Hugging Face) → `SentimentEvidence`.
- Evidence records for every fact fetched, and saved fixtures so tests never call Bayanat live.

### Part B: Frontend, design and build (Zedan, Teammate 2)

Everything in `apps/web/`, and nothing outside it.

- All frontend design and build. Every design decision is Zedan's, made in his own Claude Code session with his own skills and brief. Nothing about design is prescribed in this document or in anyone else's instructions.
- Screens for the whole flow: set up the goal, live preview numbers, start a run, watch progress, review the evidence and the plan, approve or request changes, read the report.
- A typed client for the `/api/v1` routes, written from section 6, section 7 and `docs/api-examples.md`.
- Mock mode (`NEXT_PUBLIC_USE_MOCKS=1`) so the frontend can be built before the real API is ready, then switched to the real API.
- Frontend testing and end-to-end checks with **Playwright MCP**, run from Claude Code against `vercel dev` and the Vercel preview. Notes and results go in `apps/web/TESTING.md`.
- Anything he needs from the API or data goes to Advait as a `[for A]` issue.

### Part C: Quant engine, strategy and validation (Alex, Teammate 3)

- TVM engine: future value, real value, required saving, required return, goal-crossing year, scenario grid, sensitivity.
- Monte Carlo (10,000 paths, seeded, lognormal monthly returns) with percentiles by year.
- GARCH(1,1) volatility, maximum drawdown, CVaR at 95%, stress tests.
- Quantitative Risk agent → `RiskMetrics`.
- Portfolio Strategy agent (CVXPY, long-only, weight caps, exclusions) → `StrategyCandidates` with an equal-weight benchmark and the saving-based options.
- Validation & Critic agent: rule checks (every claim has evidence, maths re-computed, data fresh, constraints met) plus a short LLM critique → `ValidationReport`.

### 8.1 Order of work

| Phase | A (Advait) | B (Zedan) | C (Alex) |
|---|---|---|---|
| **1. Foundations** | Skeleton, `vercel.json`, schemas, stubs, first deploy; check the Bayanat datasets and write `docs/data-sources.md` | Frontend session starts on mock data in `apps/web/` | TVM engine and tests matching the base case |
| **2. Build** | Graph with interrupt, routes, `api-examples.md`; first Bayanat connector with cache and fixtures; Market and Fundamental agents | Screens and typed client, built against `api-examples.md` | Monte Carlo, GARCH, risk metrics, CVXPY, risk and portfolio agents |
| **3. Connect** | Swap stubs for real agents; News agent; fix gaps found in integration | Switch from mocks to the real API; Playwright MCP runs on previews | Critic agent and its revision request |
| **4. Finish** | Production deploy, demo script, final review of every preview | Playwright MCP end-to-end run, `apps/web/TESTING.md` | Number checks against the interim report |

**Must have for the demo:** goal setup, TVM and Monte Carlo numbers, Market and Fundamental agents with Bayanat evidence, the critic, the approval step, a deployed URL.
**Nice to have** (drop first if time runs out): GARCH (fall back to historical volatility), CVXPY (fall back to three fixed allocations), the News agent, stress tests, fallback data sources.

### 8.2 Definition of done (every part)

- Code is only in your own lane and follows the shared schemas.
- Backend: `ruff check` and `pytest` pass locally and in CI. Frontend: lint and build pass, and the Playwright MCP check passes.
- No API key, token or password appears in the code or the commit history.
- No LLM output is used as a number anywhere.
- The pull request has a Vercel preview link and a short description of what changed.

### 8.3 Handoffs between the lanes

| From | To | What is handed over | Where |
|---|---|---|---|
| Advait | Zedan, Alex | Shared schemas, `RunState`, stub agents, `config.py`, `llm.py`, evidence-store helper | `nexora/schemas/`, `config.py`, `llm.py`, `store/`, `agents/stubs.py` |
| Advait | Zedan | A bare Next.js starter, the API routes, and sample requests and responses | `apps/web/`, `/api/v1`, `docs/api-examples.md` |
| Advait | Alex | `MarketResearch` with `daily_returns` for each asset (Alex needs them for volatility and drawdown) | `RunState.market_research` |
| Alex | Advait | `run_risk`, `run_portfolio`, `run_critic`, and the engine functions used by `/plan/preview` | `agents/`, `engine/` |
| Zedan | Advait | Frontend pull requests with preview links and Playwright MCP screenshots | Pull requests, `apps/web/TESTING.md` |

---

## 9. Local development

```bash
# once
git clone https://github.com/advait666202/NexoraAI.git
cd NexoraAI
npm i -g vercel
vercel link            # choose the Nexora AI project
vercel env pull apps/api/.env.local

# backend
cd apps/api
python3.12 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
pytest

# frontend
cd ../web
npm install

# everything together (from the repository root)
cd ../..
vercel dev
```

Set `USE_STUBS=1` to run the whole graph without live data while parts are still being built, and `NEXT_PUBLIC_USE_MOCKS=1` to run the frontend on mock data.

**Playwright MCP (Zedan):** with the Playwright skill activated in Claude Code, point it at the local address printed by `vercel dev`, or at the Vercel preview URL of a pull request, and run the flow: setup, start a run, watch the progress, review, approve. Check that nothing errors in the browser console. Attach the screenshots to the pull request.

---

## 10. Risks and fallbacks

| Risk | Fallback |
|---|---|
| A Bayanat dataset is slow, unavailable, or not really live | Serve the last good cached copy with its date, mark it stale, and let the critic note it; use saved fixtures for the demo if needed. |
| Bayanat has no news or no company financials | News returns `unavailable`; Fundamental reports only the facts it has. An approved fallback source can fill one field. |
| ADX or DFM price history is too short for GARCH | Use historical volatility and record the reason in `RiskMetrics`. |
| A Bayanat dataset needs a key or has licence limits | Record it in `docs/data-sources.md`; Advait adds the key to Vercel; licence notes go to the quality gate. |
| A run takes longer than 300 seconds | Cache data, keep Monte Carlo vectorised, cut the asset universe; later, move runs to Vercel Workflow. |
| Hugging Face inference is slow or unavailable | Mark sentiment as "unavailable" in the evidence and continue; the critic notes the gap. |
| GARCH or CVXPY fails | Historical volatility and fixed allocations, with the fallback recorded in the output. |
| Advait's lane is too heavy (platform plus data layer) | Move the three research agents (`market.py`, `fundamental.py`, `news.py`) to Alex, who has the lighter lane; the data layer stays with Advait. Agree this in an issue first. |
| The frontend waits on the API | Zedan builds on mock mode and `docs/api-examples.md`, so he is never blocked by the backend. |
| Vercel Services (Beta) causes a deployment issue | Deploy `apps/web` and `apps/api` as two Vercel projects and point the web app at the API URL. |
| Merge conflicts | One lane per path, small pull requests, schemas agreed first, separate sections in `requirements.txt`. |

---

*Decision support only. Not regulated financial advice. The prototype never executes trades.*
