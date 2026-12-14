# Frontend requests for Part A

What the frontend (Part B) needs from the API that `docs/Nexora_AI_Tech_Stack.md` (sections 6 and 7), `docs/api-examples.md` and `apps/api/nexora/schemas/` do not define yet. Each entry is written so it can be opened as a GitHub issue. Zedan reviews them and opens the issues; none has been opened from here.

The frontend builds on stand-in types for these (`apps/web/lib/api/provisional.ts`) and on mock data (`NEXT_PUBLIC_USE_MOCKS=1`). When a contract is published, only `lib/api/` changes; the screens do not.

Last updated with: `b/engine-garch` (GARCH volatility model in `RiskMetrics`; the Assumptions chapter reads it).

---

## Done: agent runs, `/api/v1/runs` (`a/runs-endpoint`)

- **A2, A5, A6, A7 are answered:** `POST /runs` (201, `{"run_id"}`), `GET /runs/{id}`, `POST /runs/{id}/decision` (409 bodies documented), `GET /runs/{id}/report` and `GET /runs/{id}/evidence`, with examples in `docs/api-examples.md`.
- `POST /runs` runs the LangGraph graph until the human-review stop, so the Analysis screen normally sees `awaiting_approval`, `completed` or `failed`.
- Locally, run the API with `USE_STUBS=1`: the agents that are not built yet use labelled development stand-ins (a synthetic price series, clearly marked).
- **Still open:** A4 (per-step statuses) and a Review screen with Approve and Request changes. The frontend has no decision controls yet; the route is ready.

## Done: GARCH volatility model in `RiskMetrics` (`b/engine-garch`)

The Dashboard's Assumptions chapter has a "Volatility model" block that reads `run.risk_metrics` from `GET /api/v1/runs/{id}`. It shows:
- `volatility_model`: the model, the fallback and its reason, the series, the fit window up to `fit_end`, current and long-run volatility, and the conditional years;
- `var_1y_95` and `cvar_1y_95`;
- `max_drawdown`;
- `p_goal_real` next to `baseline.p_goal_real`.

Each figure has an evidence chip built from the `risk:*` records in `volatility_model.evidence`. The new fields are mirrored in `lib/api/types.ts` and are optional there, so an older API still renders. Until a run returns them, the block says "Reported by the full analysis; none returned yet." Mock mode never fills it.

Still open:
- **Reading a run.** `GET /runs/{id}` is not served yet (A4 and A10), so the populated block has been checked only with forced responses (TESTING.md, step 10).
- **Orchestrator.** Nothing calls `agents/risk.py:run_risk` yet. It needs `market_research` with at least one series of daily returns, and raises `ValueError` when there is none.
- **History length.** `PriceSeries.daily_returns` holds at most 500 returns, which is exactly GARCH's minimum. Any shorter history falls back to constant volatility. Raising the cap, or fetching a longer series for the risk agent alone, would give GARCH more data.
- **Bundle size.** `arch==9.0.0` is in `requirements.txt` and brings `pandas` and `statsmodels` into the Vercel Python bundle. The size is not checked on a preview yet. The engine imports `arch` only inside `fit_garch`, so other routes do not load it.
- **Owner review.** `engine/garch.py`, `engine/risk.py`, `agents/risk.py` and the change to `engine/monte_carlo.py` are Part C's lane, so Alex should review them.
- **Shared schemas.** The `RiskMetrics` and `VolatilityModelInfo` changes in `schemas/quant.py`, and the change to `RunState.all_evidence()` in `schemas/run.py`, need the agreement of all three.

## Done: advisor chat, `POST /api/v1/assistant/messages` (`b/advisor-chat`)

The Ask Nexora panel calls this route through `api.sendAssistantMessage` in `lib/api/client.ts`. The contract is in `schemas/assistant.py`, mirrored in `lib/api/types.ts`, with examples in `docs/api-examples.md`.

What the panel sends:
- the goal on screen;
- its `goal_type`;
- the run id, if a run was started;
- the conversation (at most 20 messages).

What the reply carries:
- `text`;
- `figures`: engine only, each with an `evidence_id`;
- `options`: invest now, phase in, wait, reserve first, for the invest-or-wait comparison;
- `citations`: evidence id, source, claim, date, link;
- `agents_used`;
- `suggestions`.

The panel asks for `text/event-stream` and shows the `status` events as progress. A JSON reply works too. A `429` is shown as "That was a lot of questions…" with Try again. In mock mode no route is called: the reply only repeats the mock preview's figures and says that answers and recommendations need the live API.

Still open for the chat:
- **Agent reports.** It can read a run's evidence store, but no agent report, because `RunState` is not stored (A4 and A10). Once a run's state can be read, `nexora/assistant/tools.py:read_run` is the one place to extend.
- **Rate limit.** The limit is per server instance. A shared limit would use Upstash Redis, which is already in `config.Settings`.
- **Language model.** None is called unless `AI_GATEWAY_API_KEY` and `LLM_MODEL` are set in Vercel. Without one, the answers are the templates alone.
- **New engine module.** `nexora/engine/timing.py` is Part C's lane. Alex should review it.
- **Shared schemas.** `schemas/assistant.py` needs the agreement of all three.

## Done: `Goal.goal_type` (`b/setup-goal-types`)

`Goal` now has a required `goal_type` (`retirement`, `education`, `investments`, `business_expansion`, `emergency_fund`, `equipment_purchase`; `GoalType` in `schemas/common.py`). Setup asks it first. A missing or unknown type is a 422 on `goal_type`. It is stored with the goal in `RunState.goal` and the consent store, and the engine figures do not depend on it. The profiling and later agents may read it for context. Shared-schema change: needs the agreement of all three.

## A11. `[done] Return the full Monte Carlo result in the preview` (`a/preview-monte-carlo`)

- **Why:** Zedan wants every engine output on screen. `engine.simulate()` already computes `mean_real`, `median_real` and `percentiles_by_year` (10th to 90th, each year, today's AED), but `POST /api/v1/plan/preview` returns only `p_goal_real` and `p_goal_nominal`.
- **Screen:** Dashboard, "How the Python engine computed these figures" (`app/dashboard/_components/engine-workings.tsx`) and the outcome chapter: a percentile fan by year.
- **Needed:** add `monte_carlo: MonteCarloResult` (the existing schema in `schemas/quant.py`) to `PlanPreview`, with evidence records for the new figures.
- **Also open (A2):** `POST /api/v1/runs` and the run routes are not in `main.py` yet. With mocks off, Start analysis gets a 404 and says the analysis is not available on this server.
- **Part C dependency:** yes, the simulation output.

## A1. `[for A] Document the POST /api/v1/plan/preview response`

**Status: done in `b/dashboard-goal-mismatch`.** The route is in `apps/api/main.py`, the response model is `PlanPreview` in `nexora/schemas/plan.py`, and the example is in `docs/api-examples.md`. It returns every field below plus `p_goal_nominal`, `computed_at` and one evidence record per figure. The frontend type moved from `lib/api/provisional.ts` to `lib/api/types.ts`. The original request is kept below for the record.

- **Why:** The Setup screen shows the live preview. Section 7 says the route returns "instant TVM and Monte Carlo" figures, but no schema or example defines the response, so the frontend cannot type it.
- **Screen:** Setup, Plan preview panel.
- **Request:** a `Goal`, as the schema says (no change).
- **Response fields the screen uses** (names follow `engine/tvm.py` and `MonteCarloResult`; any names are fine as long as they are documented):
  - `goal`: the `Goal` the figures were computed for, echoed back. The screen compares it with the inputs on screen to mark figures as out of date, without guessing.
  - `assumptions.annual_rate`, `assumptions.inflation`, `assumptions.volatility`: the decimals the engine used. `Goal` has no fields for them, so the screen can only show them if the response does.
  - `future_value`: nominal value at the horizon, AED.
  - `real_value`: the same in today's money, AED.
  - `required_monthly_saving`: AED a month.
  - `p_goal_real` (or a full `MonteCarloResult`): probability of reaching the goal in today's money.
- **Expected behaviour:** `200` with the fields above; `422` with FastAPI's standard `{"detail": [{"loc": [...], "msg": "..."}]}` for invalid input (the screen already maps `loc` to the form field).
- **Acceptance criteria:** an example request and response in `docs/api-examples.md`; for the base case it returns 1,718,891 / 951,708 / 2,648 / about 0.36 with assumptions 0.08 / 0.03 / 0.15.
- **Part C dependency:** yes. The figures come from Alex's `engine.future_value`, `real_value`, `required_monthly_saving` and `simulate`.

## A2. `[for A] Document the POST /api/v1/runs response`

- **Why:** Setup's "Start analysis" button starts a run. Section 7 says the route "Returns `run_id`", but not the JSON shape or status code.
- **Screen:** Setup, Start analysis.
- **Response the frontend assumes:** `{"run_id": "<uuid>"}`, status `201` or `202`.
- **Acceptance criteria:** an example in `docs/api-examples.md`, including the `422` shape.
- **Part C dependency:** no.

## A3. `[for A] Evidence for engine-computed figures`

**Status: done for the preview in `b/dashboard-goal-mismatch`.** `POST /plan/preview` returns an `Evidence` record per figure (`source_id` `preview:<field>`, `url` null, `retrieved_at` the computation time); Setup and the Dashboard show its source and date. Still open for `RiskMetrics`, `MonteCarloResult` and `StrategyCandidates` in a run.

- **Why:** Every financial figure must lead to its evidence (source, date, link) from the screen it appears on. The schema allows `Evidence.url = null` for figures the engine computed itself, but no output links a figure to an `Evidence` record: the preview response, `RiskMetrics`, `MonteCarloResult` and `StrategyCandidates` carry no `source_id`. Today the Setup screen can only say "Nexora engine, no external data" and shows the date as "Not provided by the API".
- **Screens:** Setup now; Review, Evidence and Report later.
- **Needed:** for each displayed figure, either an `Evidence` record (with `retrieved_at` as the computation time, `url = null`) or a `source_id` the frontend can look up in `GET /runs/{run_id}/evidence`.
- **Acceptance criteria:** a documented way to go from any number in a response to its evidence record.
- **Part C dependency:** yes. The quant outputs would need a reference to their inputs' evidence.

## A4. `[for A] Per-step statuses in GET /api/v1/runs/{run_id}`

- **Why:** Section 7 says the route returns "current stage, step statuses, and the filled parts of RunState". `RunState` has `stage` but no step statuses, and `Stage` has 12 values while the brief describes a seven-step progress screen.
- **Screen:** Analysis (`/analysis`, now built). Until this lands, the screen maps each `Stage` to one of the nine workflow steps itself (`lib/workflow.ts`) and shows only the current stage the API returns.
- **Needed:** the list of steps the progress screen should show, each with a status (for example `pending` / `running` / `done` / `failed` / `skipped`) and optionally start and finish times.
- **Acceptance criteria:** documented in section 6 or `api-examples.md`, with which `Stage` values map to which step.
- **Part C dependency:** no.

## A5. `[for A] Document the report response`

- **Why:** `GET /api/v1/runs/{run_id}/report` returns "final report JSON with every figure's evidence", but there is no schema for it.
- **Screen:** Report (not built yet). The client types it as `unknown` for now.
- **Acceptance criteria:** a schema or example in `api-examples.md`.
- **Part C dependency:** possibly, for the figures it includes.

## A6. `[for A] Error response format and the decision endpoint's rejections`

- **Why:** Only FastAPI's default `422` shape is known. The frontend needs to know what `POST /runs/{run_id}/decision` returns when a run is not at `awaiting_approval` or validation has not passed (the screen relies on the backend for that rule), and what an unknown `run_id` returns.
- **Screens:** Review; any screen that loads a run.
- **Needed:** status codes and body for: run not found, decision at the wrong stage, decision when `validation_report.passed` is false. The frontend currently maps `404` to "not available" and `409` to "not available at the current stage".
- **Acceptance criteria:** documented in `api-examples.md`.
- **Part C dependency:** no.

## A7. `[for A] GET /api/v1/runs/{run_id}/evidence response shape`

- **Why:** Section 7 says "all evidence records for the run". The frontend assumes a JSON array of `Evidence`; it could also be wrapped in an object.
- **Screen:** Evidence (not built yet).
- **Acceptance criteria:** an example in `api-examples.md`.
- **Part C dependency:** no.

## A8. `[for A] Freshness of data on screen`

- **Why:** Screens must never present stale data as fresh. `DataQualityReport.stale_series` lists stale series as free text (`"ADX:ADNOCDIST, last 2026-11-30"`), and `Evidence` has `data_date` but no freshness limit or stale flag. The frontend should not decide freshness on its own.
- **Screens:** Evidence, Review, Report.
- **Needed:** a per-evidence `stale` flag (or the freshness limit used by the quality gate), so a figure can be marked stale next to its source.
- **Acceptance criteria:** documented field; the critic and the screen agree on what is stale.
- **Part C dependency:** the critic's `stale_data` issue type uses the same rule.

## A9. `[for A] Let the goal carry planning assumptions`

- **Why:** The design specification (`apps/web/docs/design-spec.md`, section 7.1) lists expected return, inflation and volatility as Setup inputs, clearly labelled as assumptions. `Goal` has no fields for them, so the Setup screen can only display them as values supplied by Nexora (see A1). If they are meant to be user-editable, the contract needs to accept them.
- **Screen:** Setup, Planning assumptions section.
- **Needed:** optional fields on `Goal` (for example `annual_rate`, `inflation`, `volatility`, as decimals) that `/plan/preview` and `/runs` use when present. The response should say which assumptions came from the user and which were defaults.
- **Expected behaviour:** values left out fall back to the platform's defaults; out-of-range values return a 422 naming the field.
- **Acceptance criteria:** schema change agreed by all three (it touches `nexora/schemas/`), plus examples in `docs/api-examples.md`.
- **Part C dependency:** yes. The engine and the profiling defaults would read them.

## A10. `[for A] Read the current plan after a reload`

- **Why:** The Dashboard shows the goal and run that Setup started in the same browser tab, held in memory only (no browser storage of financial data). After a reload or on a second device there is nothing to show, because no route returns "my current goal and latest run".
- **Screen:** Dashboard, later Review and Report.
- **Needed:** a documented way to list or fetch a person's latest run with its `goal` (for example `GET /api/v1/runs?latest=1`), or confirmation that runs are only reachable by `run_id` and the URL should carry it.
- **Acceptance criteria:** documented in `api-examples.md`; the Dashboard can rebuild its view from the API alone.
- **Part C dependency:** no.

## Open question: which data providers the agents use

The agent workflow file (`Nexora_AI_Agent_Workflow.html`) names Alpha Vantage, FRED and SEC filings as data sources; the technical document names Bayanat. The frontend shows whatever source each evidence record carries, so it needs no change either way, but the Home page and FAQ describe sources in words. Until Advait confirms, they follow the technical document.

## Note for Vercel previews

To show the frontend on mock data, the Preview environment needs `NEXT_PUBLIC_USE_MOCKS=1` (already listed in `.env.example`). It is read at build time, so a redeploy is needed after changing it. With it unset, the preview calls the real API and, until A1 and A2 exist, Setup shows its error state.
