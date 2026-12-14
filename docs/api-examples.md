# Nexora AI API examples

A sample request and response for every `/api/v1` route, so the frontend can be built against them before the backend is finished. The routes are listed in [Nexora_AI_Tech_Stack.md](Nexora_AI_Tech_Stack.md), section 7, and the field names come from section 6.

The frontend always calls the relative path (`/api/v1/...`), so every Vercel preview talks to its own backend. Money is in AED and rates are decimals (`0.08`, not `8`).

Each route's example is added here in the same pull request that adds the route.

| Route | Example |
|---|---|
| `GET /api/v1/health` | [Below](#get-apiv1health) |
| `POST /api/v1/plan/preview` | [Below](#post-apiv1planpreview) |
| `POST /api/v1/assistant/messages` | [Below](#post-apiv1assistantmessages) |
| `POST /api/v1/runs` | [Below](#post-apiv1runs) |
| `GET /api/v1/runs/{run_id}` | [Below](#get-apiv1runsrun_id) |
| `POST /api/v1/runs/{run_id}/decision` | [Below](#post-apiv1runsrun_iddecision) |
| `GET /api/v1/runs/{run_id}/report` | [Below](#get-apiv1runsrun_idreport) |
| `GET /api/v1/runs/{run_id}/evidence` | [Below](#get-apiv1runsrun_idevidence) |

The interactive API docs, generated from the code, are at `/api/v1/docs`.

## GET /api/v1/health

Checks that the API is up. Returns `ok` and the app version.

Request:

```http
GET /api/v1/health
```

Response `200 OK`:

```json
{
  "status": "ok",
  "version": "0.1.0"
}
```

## POST /api/v1/plan/preview

The assumptions come from World Bank UAE data (share index return and volatility, latest inflation). The example below shows the fallback defaults (8%, 3%, 15%), used when that data cannot be read; a normal response has other figures and two more evidence records, `preview:assumption:return` and `preview:assumption:inflation`.

Instant engine figures for a goal, for the Setup preview and the Dashboard. The body is a `Goal` (section 6). The figures come from `nexora.engine`: `future_value`, `real_value` and `required_monthly_saving` (TVM, monthly compounding) and `simulate` (10,000 lognormal paths, seed 42). No agents, no LLM and no market data, so the same goal always gives the same figures.

- The body needs `goal_type`, one of `retirement`, `education`, `investments`, `business_expansion`, `emergency_fund` or `equipment_purchase`. It frames the wording on screen and the agents' context; the figures do not depend on it. A missing or unknown type is a `422` on `goal_type`.
- `goal` is the request's goal echoed back unchanged. A screen compares it with the inputs it shows, so it can tell whether the figures belong to them.
- `assumptions` are the planning assumptions the engine used, as decimals. They are the platform defaults from section 6.1 for every goal for now (8% return, 3% inflation, 15% volatility); they are supplied by Nexora, not by the person.
- Amounts are AED and are not rounded; rounding to the dirham is the screen's job. `required_monthly_saving` is `0` when current savings alone reach the goal.
- `evidence` holds one record per figure, with `source_id` `preview:<field>` (for example `preview:future_value`). The engine computed them, so `url` is `null`; `retrieved_at` is `computed_at`.

Request (the base case from section 6.1):

```http
POST /api/v1/plan/preview
Content-Type: application/json

{
  "goal_type": "retirement",
  "target_amount": 1000000,
  "years": 20,
  "current_savings": 50000,
  "monthly_saving": 2500,
  "risk_comfort": "balanced",
  "exclusions": []
}
```

Response `200 OK` (the last three evidence records are cut here; they follow the same pattern for `required_monthly_saving`, `p_goal_real` and `p_goal_nominal`):

```json
{
  "goal": {
    "goal_type": "retirement",
    "target_amount": 1000000.0,
    "years": 20,
    "current_savings": 50000.0,
    "monthly_saving": 2500.0,
    "risk_comfort": "balanced",
    "exclusions": []
  },
  "assumptions": {
    "annual_rate": 0.08,
    "inflation": 0.03,
    "volatility": 0.15
  },
  "future_value": 1718891.177594122,
  "real_value": 951708.3691186621,
  "required_monthly_saving": 2648.076458408101,
  "p_goal_real": 0.3603,
  "p_goal_nominal": 0.8183,
  "computed_at": "2026-12-13T07:55:54.369751Z",
  "evidence": [
    {
      "source_id": "preview:future_value",
      "claim": "Nominal value after 20 years: AED 1,718,891",
      "source_name": "Nexora engine: time value of money",
      "publisher": "Nexora AI",
      "resource_id": null,
      "url": null,
      "retrieved_at": "2026-12-13T07:55:54.369751Z",
      "data_date": null
    },
    {
      "source_id": "preview:real_value",
      "claim": "Value after 20 years in today's money: AED 951,708",
      "source_name": "Nexora engine: time value of money",
      "publisher": "Nexora AI",
      "resource_id": null,
      "url": null,
      "retrieved_at": "2026-12-13T07:55:54.369751Z",
      "data_date": null
    }
  ]
}
```

A different goal gets its own figures. For example `target_amount` 500,000 over 15 years with 1,500 a month returns that goal in `goal` and figures computed for it; nothing is reused from the base case.

Response `422 Unprocessable Content` for invalid input, in FastAPI's standard shape. `loc` ends with the field name, which the screen maps back to the form field:

```json
{
  "detail": [
    {
      "type": "greater_than",
      "loc": ["body", "target_amount"],
      "msg": "Input should be greater than 0",
      "input": 0,
      "ctx": { "gt": 0.0 }
    }
  ]
}
```

## POST /api/v1/assistant/messages

The advisor chat ("Ask Nexora"). It answers the last user message about the goal in the body. Read-only: it never trades, never names a security to buy or sell, and declines requests for regulated advice.

- **Numbers come only from the engine.** Every number in `text` is also in `figures`, and every figure has `source: "engine"` and an `evidence_id` that matches one of `citations`. A language model is called only when `AI_GATEWAY_API_KEY` is set. It gets the question and the topic, never the amounts, and it may add one paragraph of explanation. That paragraph is dropped if it contains a digit, a magnitude word, a recommendation or a promise. `llm_used` says whether it was kept.
- **Topics.** A fixed keyword router (`nexora/assistant/router.py`) picks the tools:
  - `goals`: preview figures.
  - `tvm`: required saving, required return or crossing year.
  - `invest_or_wait`: the timing comparison in `nexora/engine/timing.py`.
  - `datasets`: the planned dataset catalogue.
  - `news`: a stub that reports `unavailable`.
  - `agent_evals`: the run's stored evidence.
  - `refusal`: the guardrail; no tools run.
  - `general`: a short description of what the assistant can do.
- **Invest or wait.** It compares four options on the same 10,000 seeded paths, so the differences come from timing alone:
  - invest now;
  - phase in over 12 months;
  - wait 12 months, then invest;
  - keep the first 12 months of savings as a cash reserve.

  Cash earns 0%; that is an assumption of the comparison. "Invest now" is exactly the preview's simulation. Each option has three figures:
  - the chance of reaching the goal in today's money;
  - the median outcome in today's money;
  - the 10th-percentile total after 12 months.
- **Runs.** With `run_id`, the assistant reads that run's evidence store and cites the records. Agent reports (RunState) are not stored by the API yet, and the reply says so.
- **Rate limit.** 10 questions a minute per client: the first `X-Forwarded-For` address, else `X-Real-IP`, else the socket address. Over the limit returns `429` with `Retry-After` in seconds. The window is kept in memory per server instance.
- **Streaming.** Send `Accept: text/event-stream` to get Server-Sent Events, in this order:
  - `status` with `{"stage": "routing", "topic": ...}`;
  - `status` with `{"stage": "answered", "agents_used": [...]}`;
  - `reply`, with the same body as the JSON response;
  - `done`.

  If the answer fails after the stream starts, an `error` event (`{"detail": "..."}`) replaces `reply`. Without that header the response is plain JSON.

Request:

```json
{
  "run_id": null,
  "goal": {
    "goal_type": "retirement",
    "target_amount": 1000000,
    "years": 20,
    "current_savings": 50000,
    "monthly_saving": 2500,
    "risk_comfort": "balanced"
  },
  "goal_type": "retirement",
  "messages": [
    { "role": "user", "content": "How much would I need to save each month?" }
  ]
}
```

Request rules:

- `run_id` is optional.
- `goal_type` is optional. If it is sent, it must equal `goal.goal_type`.
- `messages` holds 1 to 20 messages, oldest first.
- Each message's `content` is 1 to 2,000 characters.
- The last message must have `role` `"user"`.
- A request that breaks any of these rules gets a `422`.

Response `200 OK`:

```json
{
  "text": "To reach your retirement goal of AED 1,000,000 in 20 years in today's money at 8% a year, the time value of money gives AED 2,648 a month, on top of the AED 50,000 you have now. You entered AED 2,500 a month.",
  "topic": "tvm",
  "figures": [
    {
      "label": "Monthly saving needed for your goal",
      "value": 2648.076458408101,
      "unit": "AED",
      "source": "engine",
      "evidence_id": "preview:required_monthly_saving",
      "option": null
    }
  ],
  "options": [],
  "citations": [
    {
      "evidence_id": "preview:required_monthly_saving",
      "source": "Nexora engine: time value of money. Published by Nexora AI.",
      "claim": "Monthly saving that reaches AED 1,000,000 in today's money: AED 2,648",
      "date": "2026-12-13T09:30:00Z",
      "url": null
    },
    {
      "evidence_id": "assistant:assumptions",
      "source": "Nexora planning assumptions (platform defaults). Published by Nexora AI.",
      "claim": "Planning assumptions: 8.0% a year expected return, 3.0% a year inflation, 15.0% annual volatility (docs/Nexora_AI_Tech_Stack.md, section 6.1)",
      "date": "2026-12-13T09:30:00Z",
      "url": null
    }
  ],
  "agents_used": ["topic_router", "engine_tvm"],
  "suggestions": [
    "How long until my balance reaches the goal?",
    "What are my chances of reaching my goal?",
    "What return would my goal need?"
  ],
  "llm_used": false,
  "computed_at": "2026-12-13T09:30:00Z"
}
```

For "Should I invest now or phase in?", the reply has `topic` `"invest_or_wait"`. It has one `options` entry per approach (`key`, `title`, `trade_off`) and three figures per option, linked by `option`. The base case gives:
- invest now 36%;
- phase in 36%;
- wait 35%;
- reserve first 31%.

The first option's entries:

```json
{
  "options": [
    {
      "key": "invest_now",
      "title": "Invest now",
      "trade_off": "All of your savings are in the market from day one, so they have the most time to grow. A fall soon after you start hits the whole amount."
    }
  ],
  "figures": [
    { "label": "Chance of reaching your goal in today's money", "value": 0.3603, "unit": "probability", "source": "engine", "evidence_id": "assistant:timing:invest_now", "option": "invest_now" },
    { "label": "Median outcome, in today's money", "value": 839279.9453699902, "unit": "AED", "source": "engine", "evidence_id": "assistant:timing:invest_now", "option": "invest_now" },
    { "label": "Low case after 12 months (10th percentile)", "value": 72500.24583218536, "unit": "AED", "source": "engine", "evidence_id": "assistant:timing:invest_now", "option": "invest_now" }
  ]
}
```

A request for regulated advice ("Should I buy Emaar shares?") returns `topic` `"refusal"` and `agents_used` `["topic_router", "guardrail"]`. It has no figures and no citations. Its text declines politely and offers the questions the assistant can answer.

Response `429 Too Many Requests`, with the header `Retry-After: 42`:

```json
{ "detail": "Too many questions in a short time. Try again in a minute." }
```

Response for SSE, abridged:

```text
event: status
data: {"stage":"routing","topic":"tvm"}

event: status
data: {"stage":"answered","agents_used":["topic_router","engine_tvm"]}

event: reply
data: {"text":"To reach your retirement goal of ...","topic":"tvm", ...}

event: done
data: {}
```

## Agent runs: `/api/v1/runs`

A run takes a goal through every agent: profiling, then market, fundamental and news research in parallel, the quality gate, risk, portfolio and the critic (which may ask for one revision), and then it **stops for human review**. `POST /runs` runs the graph until that stop, as section 7 says, so the response comes back when the run is waiting for a person or has failed. `POST /runs/{id}/decision` resumes it.

- **Figures come only from `nexora.engine`** through the agents; no node writes a number of its own. `monte_carlo_result` is the plan's own simulation at the planning assumptions, the same figures as `/plan/preview`.
- **Every agent is real.** Market Research serves one synthetic price series (`SYNTHETIC-SERIES`, fixed seed; no open ADX or DFM feed exists), and its evidence, coverage gaps and the quality gate's licence note say it is synthetic, plus World Bank UAE inflation. Fundamental Research reports CMA's yearly totals as evidence and no companies, because no dataset names one. News reports `unavailable` unless fallback sources are on and `NEWS_API_KEY` is set; FinBERT scores the headlines when Hugging Face answers, otherwise VADER. The quality gate checks dates, units, missing values and licences, and stops the run only when the risk agent cannot use the price data. Risk is GARCH on the series; Portfolio tests three fixed mixes of the series and cash, and its `fallback_note` says why. The Validation & Critic agent recomputes the engine figures, checks the evidence, the weights and the exclusions, and lists the known limits (synthetic prices, unavailable news, data marked out of date) as notes.
- **`USE_STUBS`** no longer changes anything: no stand-in is left. An agent that returns nothing still fails the run with `error: "... agent is not built yet: it returned nothing."`.
- **Checkpoints:** in memory, or in Postgres when `DATABASE_URL` is set. In memory, runs last as long as the process, so a serverless deployment needs `DATABASE_URL`.
- **Errors:** every 404 and 409 body is FastAPI's `{"detail": "<plain sentence>"}`; 422 is FastAPI's validation body.

### POST /api/v1/runs

Body: a `Goal`, the same as `/plan/preview`. Response `201`:

```json
{ "run_id": "53841a1e-6a08-45d5-8af1-10585d1338d9" }
```

`422` for an invalid goal (for example `"years": 0`). A run that fails inside the graph is still created (`201`): read why with `GET /runs/{id}`.

### GET /api/v1/runs/{run_id}

`200` with the `RunState`: every agent's model once it has run, `null` before. Shape (agent models shortened; the figures are from a stubbed run of 1,500,000 AED over 25 years, 80,000 today, 3,000 a month):

```json
{
  "run_id": "53841a1e-6a08-45d5-8af1-10585d1338d9",
  "stage": "awaiting_approval",
  "revision_count": 0,
  "approval": null,
  "error": null,
  "goal": { "goal_type": "retirement", "target_amount": 1500000.0, "years": 25, "...": "..." },
  "investor_profile": { "risk_band": "balanced", "volatility_assumption": 0.15, "...": "..." },
  "market_research": { "benchmarks": [{ "symbol": "SYNTHETIC-SERIES", "...": "..." }], "inflation_rate": 0.0125, "coverage_gaps": ["ADX and DFM prices are not available as open data: ..."], "evidence": [{ "source_id": "market:synthetic-series", "...": "..." }, { "source_id": "market:inflation:ARE:2025", "...": "..." }] },
  "fundamental_analysis": { "issuers": [], "coverage_gaps": ["No company-level facts: ..."], "evidence": [{ "source_id": "fundamental:cma:licensed:2025", "...": "..." }, { "source_id": "fundamental:cma:revoked:2025", "...": "..." }] },
  "sentiment_evidence": { "status": "unavailable", "items": [], "evidence": [] },
  "data_quality_report": { "passed": true, "licence_notes": ["SYNTHETIC-SERIES is synthetic development data, ..."], "...": "..." },
  "risk_metrics": { "volatility_used": 0.1565, "p_goal_real": 0.4413, "volatility_model": { "model": "GARCH(1,1) with Student-t errors", "...": "..." }, "...": "..." },
  "monte_carlo_result": { "p_goal_real": 0.4488, "p_goal_nominal": 0.8952, "mean_real": 1661865.0, "median_real": 1391981.0, "percentiles_by_year": ["..."] },
  "strategy_candidates": { "options": ["..."], "saving_options": ["..."], "benchmark": {}, "fallback_note": "Fixed allocations: the run has only one price series, SYNTHETIC-SERIES (synthetic data, not market data), so an optimiser would have nothing to choose between. Three fixed long-only mixes of the series and cash are tested instead (30%, 60% and 90% in the series). ... The benchmark is an equal 50/50 mix." },
  "validation_report": { "passed": true, "issues": [{ "type": "other", "detail": "Known limit: SYNTHETIC-SERIES is synthetic development data, not licensed market data.", "agent_to_rerun": null }], "revision_requested": false }
}
```

Stages, in order: `profiling`, `research`, `quality_gate` (not kept: the gate moves straight to `risk` or `failed`), `risk`, `portfolio`, `critic`, `awaiting_approval`, then `report` and `completed`; `changes_requested` while a revision runs; `failed` with `error`. Because `POST` runs to the review stop, a client normally sees `awaiting_approval`, `completed` or `failed`. `404` for an unknown id.

### POST /api/v1/runs/{run_id}/decision

Body: `{"decision": "approve" | "changes", "note": ""}`. `decided_at` is set by the server; one sent in the body is ignored.

- `approve`: writes the report. `200` with the `RunState` at `stage: "completed"`.
- `changes`: runs risk, portfolio and the critic again and stops for review again. `200` with `revision_count: 1` and `stage: "awaiting_approval"`.
- `409` with a plain `detail` when the run is not at `awaiting_approval` (`"The run is not waiting for a decision (stage 'completed')."`), when its validation did not pass, or when `changes` comes after the one revision was used (`"The run already used its 1 revision. Approve it or start a new run."`). `404` for an unknown id, `422` for another decision.

### GET /api/v1/runs/{run_id}/report

`200` once the run is `completed`; `409` before. The approved plan, every part as the agents returned it, plus all evidence. No figure is added:

```json
{
  "run_id": "...",
  "generated_at": "2026-12-13T10:47:00.910Z",
  "goal": {},
  "approval": { "decision": "approve", "note": "", "decided_at": "..." },
  "investor_profile": {}, "risk_metrics": {}, "monte_carlo_result": {},
  "strategy_candidates": {}, "validation_report": {}, "data_quality_report": {},
  "evidence": [{ "source_id": "stub:market:synthetic-series", "...": "..." }]
}
```

### GET /api/v1/runs/{run_id}/evidence

`200` with every `Evidence` record of the run, each `source_id` once, in the order the agents ran (`RunState.all_evidence()`). `404` for an unknown id.
