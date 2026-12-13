# Frontend testing log

Browser checks run after every implementation step with Microsoft's `playwright-cli` (`npm i -g @playwright/cli`, version 0.1.26), the command-line form of Playwright MCP, driving headless Chromium. It is installed globally, not in this project. Only what is written here was tested; anything not listed was not.

Viewports: laptop 1440 × 900 and phone 390 × 844, plus spot checks at 320, 768 and 1200 wide.

---

## Step 17: Evidence opened from a figure (`b/ui-evidence-links`), 2026-12-13

What changed (design-spec 7.4):
- **From a figure to its record.** When a figure has its own record in the run's evidence, its Evidence disclosure links to `/evidence?record=<source_id>&from=<figure>`. These are the `risk:*` records:
  - Dashboard: the volatility model, 1-year VaR, 1-year CVaR, largest fall and the baseline comparison;
  - Review: the fitted-model goal probability and the largest fall;
  - Report: the same two, plus the 1-year VaR.

  The URL carries the record id and the figure's label only, never a figure or a goal input.
- **New on Review and Report.** These risk figures now carry their own evidence, as on the Dashboard. A figure gets one only when the run returned the record for that exact figure. Plan simulation figures, the volatility used and the daily CVaR have no record in the run yet (handoff A3), so they are unchanged. Preview figures have no link: the Evidence page lists a run's records only.
- **Evidence page.**
  - Opened from a figure, it starts with "The evidence for", the figure's name and its record; the record is also marked in the list.
  - A record the run does not hold is reported as missing.
  - Each record is tagged by origin: External source (it has a link) or Produced by Nexora (no link).
  - A "Show" filter appears only when the run has both kinds of record, and combines with the text filter.
  - The page is still prerendered; the record in the URL is read in a Suspense boundary.

Run as:
- `npm run lint` and `npx tsc --noEmit` clean; `npm run build` with and without `NEXT_PUBLIC_USE_MOCKS=1`; `/evidence` stays static.
- Live-mode build served by `next start`, behind the proxy, against FastAPI with `USE_STUBS=1` and no `DATABASE_URL` (in-memory store).
- Headless Chromium 1255 driven by a playwright-core script.

| Check | Result |
|---|---|
| Review → Evidence | Pass: largest fall's disclosure links to `record=risk:max_drawdown`; the page opens on "The evidence for / Largest fall in the price history" with the engine's record (20.9% over 500 trading days of STUB-SYNTHETIC); that record is marked in the list |
| Dashboard → Evidence | Pass: 1-year VaR opens `risk:var_1y_95` under "The 1-year value at risk", source "Nexora engine: Monte Carlo simulation (10,000 paths, seed 42)" |
| Report → Evidence | Pass after approving: the fitted-model probability, largest fall and 1-year VaR each have a disclosure; VaR opens its record |
| Missing record | Pass (forced: the API's list without `risk:max_drawdown`): "This run has no record risk:max_drawdown." with where it was opened from |
| Origin tags | Pass: all 6 records of a stub run read "Produced by Nexora"; no "Show" filter, since there is one kind |
| Origin filter | Pass (forced: one labelled external test record added to the API's 6): All 7 / External 1 / Produced by Nexora 6; with "value at risk" typed, 2 and 0 ("No record matches"); arrow keys move between options |
| 390 wide, reduced motion | Pass: no horizontal overflow |
| Dark theme | Pass: no overflow; selection edge in lavender |
| Console | No errors |

Not tested: mock mode in the browser (mock runs return no evidence), a real external record from the API (none exists yet), Firefox and Safari, screen readers, the Vercel preview.

Screenshots: `ev-focus-1440.png`, `ev-focus-390.png`, `ev-focus-1440-dark.png`, `ev-filter-1440.png` (the forced test record), `rv-figure-evidence-1440.png`.

---

## Step 16: Analysis states and step detail (`b/ui-analysis-steps`), 2026-12-13

What changed (design-spec 7.3 and 10):
- **Step detail.** Each of the nine steps is a button. Selecting one opens a panel under the sequence, showing:
  - the stages it covers;
  - which `RunState` outputs it returned;
  - what those outputs hold: the goal, the profile, research counts and coverage gaps per agent, the quality gate's lists, the volatility model, the number of plan options, the critic's issues, or the decision;
  - how many evidence records they carry, with a link to Evidence.

  The panel follows the current step until you pick one. Figures stay on the Dashboard and Review, where their evidence is.
- **Failed run.** Every step used to say "Not started". Now each step says what the run holds: "Output returned", "Some outputs returned" or "No output". The panel adds that the API does not say which step failed (A4).
- **Unreadable run.** If the first read fails, the page now says "The run could not be read." It no longer says "the last known state stays on screen", because there is none. Steps, agents and shared state read "Not read yet" instead of "Not started" or "Empty". This was left over from step 15.
- Review's labels for risk comfort and validation issues moved to `lib/run-labels.ts`, so both pages use the same words.

Run as:
- `npm run lint` and `npx tsc --noEmit` clean; `npm run build` with and without `NEXT_PUBLIC_USE_MOCKS=1`.
- Live-mode build served by `next start`, behind the proxy (`NEXORA_API_ORIGIN`), against FastAPI on 127.0.0.1:8000 with no `DATABASE_URL` (in-memory store): with `USE_STUBS=1` for a run that reaches review, without it for a run that fails.
- Headless Chromium 1255 driven by a playwright-core script.

| Check | Result |
|---|---|
| Run at review | Pass: steps 1 to 7 "Finished", 8 "Waiting for you" (selected, `aria-pressed`), 9 "Not started" |
| Step detail | Pass for every step. Research: 3 outputs returned, counts, coverage gaps per agent, 1 evidence record. Quality gate: Passed, the licence note. Risk: GARCH(1,1) with Student-t errors, 5 evidence records. Portfolio: 1 allocation and 1 saving option with the stub's note. Critic: Validation passed and its note. Intake: the goal, tagged User-provided. Report: says it is written after approval |
| Keyboard | Pass: Tab moves from Quality gate to Risk analysis; Enter selects it (`aria-pressed` follows); the violet ring sits on the whole step |
| Failed run (no stubs) | Pass: "The analysis stopped." with the API's reason; Goal intake "Output returned", every other step and agent "No output" / "Not returned"; the panel opens on Investor profiling and says the API does not report which step failed |
| Unreadable run (forced 500 on `GET /runs/{id}`) | Pass: "The run could not be read."; "Not read" alert with the reason; all steps and shared state "Not read yet" |
| 390 wide, reduced motion | Pass: no horizontal overflow; the panel does not animate |
| Dark theme | Pass: lavender underline on the selected step, mint "Validation passed" |
| Console | No errors besides the forced 500s |

Not tested: mock mode in the browser, `aria-current` with a screen reader, Firefox and Safari, the Vercel preview.

Screenshots: `an-steps-1440.png`, `an-failed-1440.png`, `an-unread-1440.png`, `an-detail-390.png`, `an-dark-1440.png`.

---

## Step 15: Quality sweep, accessibility and data states (`b/ui-quality-sweep`), 2026-12-13

What was checked: every page, live and in mock mode. In each case: structure, text contrast, focus visibility, and what happens when the API is slow, fails, is offline, rejects an input, or stops in the middle of a session.

Method:
- An in-page audit run through playwright-cli on 11 page states, light and dark: one `h1`, no skipped heading levels, a name on every control and link, landmarks, labelled navigation, no duplicate ids, names for `svg role=img`, and WCAG AA contrast for every visible text node.
- Tabbing through Home, Setup, the Dashboard and Review.
- The mock scenarios `?mock=slow`, `error`, `offline` and `invalid`.
- Stopping the FastAPI process during a live session.

Found and fixed:

| Issue | Fix |
|---|---|
| Setup review step: a 422 said "Check the highlighted fields" but nothing was highlighted (the fields are on earlier steps) | The rejected row is marked with an edge and the API's message; its button reads "Fix ...", and following it jumps to that question with the error on the field |
| Footer said "API: ok" after the API had stopped (checked once on load) | Health is re-checked on every page change and every 30 seconds while the tab is visible |
| Review said "The agents are still working: step 1 of 9" when it could not read the run | It now says "The run could not be read." beside the error |

Checked and passing:

| Check | Result |
|---|---|
| Structure | All 11 page states: one `h1`, no skipped levels, every control named, landmarks, no duplicate ids, chart alternatives |
| Contrast | No failures in light or dark. One false positive: the map's engine labels sit on dark WebGL plates the audit cannot see |
| Focus | Every tab stop on Home (22), Setup (12), Dashboard (13) and Review (13) shows a visible ring |
| Slow | Dashboard shows "Loading the estimate", then the figures |
| Error and offline | Dashboard "Estimate unavailable" with a reason and Try again; Setup "Preview failed" with Try again, and Start analysis shows the reason; Analysis keeps the last state and adds "Update failed" |
| API stopped mid-session | Review, Report, Evidence and Dashboard each show their error with Try again where it applies; the footer says "API: unreachable" |
| Console | No errors besides the expected failed requests |

Not changed (in PR #22's files, to avoid adding conflicts): the Analysis page shares Review's old "step 1 of 9" wording when the first read fails.

Not tested: screen readers, Firefox and Safari.

Screenshots: `qs-dashboard-error.png`, `qs-dashboard-offline.png`, `qs-setup-error.png`, `qs-setup-invalid.png`, `qs-report-api-down.png`.

---

## Step 14: "Try a change" explorer on the Dashboard (`b/ui-what-if`), 2026-12-13

What changed: a Dashboard chapter, "Try a change", with sliders and number fields for the monthly contribution, horizon, savings today and goal. Changes go to `POST /plan/preview` 400 ms after the last move, and older requests are cancelled. The engine's figures for the changed plan appear beside your plan's figures. "Use this as my plan" makes the change the tab's plan. The browser computes nothing; in mock mode the explorer says it cannot estimate changes. Frontend only, and none of the files PR #22 touches.

Run as: `npm run lint` and `npx tsc --noEmit` clean; FastAPI on 127.0.0.1:8000; live-mode production build; playwright-cli.

| Check | Result |
|---|---|
| At rest | Pass: "Move a control to see the engine's estimate..."; Use this as my plan disabled |
| Slider by keyboard | Pass: monthly 3,000 to 4,000 with Arrow Right; the engine answered 62% against 45%, 2,097,319 against 1,643,103 in today's money; required monthly 2,685 in both, as expected |
| Typed number | Pass: horizon 30 gives 77%; a direct API call for the same goal gives 0.7671 |
| Use this as my plan | Pass: header reads "A retirement goal of 1,500,000 AED in 30 years"; the explorer restarts from the new plan (your plan: 4,000) |
| Console | No errors |

Not tested: mock mode in the browser (the explorer uses the same goal-matching rule as the rest of the Dashboard), Firefox and Safari slider styling, screen readers.

Screenshot: `wi-explorer-1440.png`.

---

## Step 13: Report and Evidence pages, Dashboard chart fixes (`b/ui-report`), 2026-12-13

What changed:
- `/report` shows the approved plan from `GET /runs/{id}/report`: the decision, the goal, the range of outcomes (a fan chart and the full year-by-year table of the engine's percentiles), risk, options, checks and sources. There is a print or save-as-PDF button. Before approval it shows the API's 409 explanation.
- `/evidence` lists every record from `GET /runs/{id}/evidence`, grouped by source, with a filter.
- Both pages are enabled in the nav and the sidebar. Review links to them.
- `getReport` is typed (`RunReport`). The mock answers report and evidence calls the way the API would for a mock run.
- Dashboard fixes:
  - narrow screens get a goal line in each bar and a legend;
  - the axis picks a round step with at most four intervals, so tick labels no longer collide.

Run as: `npm run lint` and `npx tsc --noEmit` clean; FastAPI from `a/runs-endpoint` with `USE_STUBS=1`; live-mode production build; playwright-cli.

| Check | Result |
|---|---|
| Report before approval | Pass: "The report is written once you approve the plan." with the API's sentence and a link to the review |
| Report after approval | Pass: "Approved on 13 Dec 2026, 11:18 UTC."; seven sections; fan chart (3 paths); 26 table rows for years 0 to 25; print button |
| Evidence | Pass: "6 records from 4 sources."; filter "synthetic" shows 3 of 6; a filter with no match says so |
| Dashboard axis | Pass: ticks 0, 1,000,000 to 4,000,000 with no overlapping labels at 1440 and at 800 wide (was 0 to 3,500,000 every 500,000, colliding) |
| Dashboard goal, 800 wide | Pass: legend "Goal 1,500,000" and a goal line in each bar (was missing) |
| 390 wide | Pass: no overflow on Report or Evidence |
| Console | One expected 409 from the report before approval |

Not tested: printing to paper or PDF, Firefox and Safari, screen readers.

Screenshots: `rp-report-1440.png`, `rp-report-fan.png`, `ev-evidence-1440.png`, `db-goal-800.png`.

---

## Step 12: Review screen with Approve and Request changes (`b/ui-review`), 2026-12-13

What changed: a Review screen at `/review` (now in the nav and the sidebar; Analysis links to it). It shows the goal, the engine's figures, the options, the critic's findings, the data checks and the evidence, and a decision rail. Approve and Request changes are enabled only when the API's stage is `awaiting_approval` and the validation report passed. Request changes also needs the one revision to be unused. Each action asks for confirmation. A 409 is shown in the API's own words (`ApiError.serverDetail`). `postDecision` now returns `RunState`. It needs the run routes from PR #20.

Run as: `npm run lint` and `npx tsc --noEmit` clean; FastAPI from `a/runs-endpoint` with `USE_STUBS=1`; live-mode and mock-mode production builds; playwright-cli.

| Check | Result |
|---|---|
| No run | Pass: "There is nothing to review yet." with a link to Setup |
| Live: reach review | Pass: Setup (Education, 400,000 AED, 12 years), Start analysis, Analysis, "Open your review"; "The agents have finished. Check the plan, then decide." |
| Conditions | Pass: waiting, validation passed and revisions 0 of 1 all shown as met; both buttons enabled |
| Request changes | Pass: confirm step takes focus; after confirming, "Changes requested..." shows, revisions read 1 of 1 and Request changes is disabled |
| Cancel | Pass: returns to the two buttons |
| Approve | Pass: with a note, "Approved on 13 Dec 2026, 11:01 UTC." and the note; statement "You approved this plan."; Analysis reads "The analysis is complete." |
| Mock mode, 390 wide | Pass: the mock run waits for review with "No validation report yet"; both buttons disabled; mock note shown; no overflow |
| Console | No errors |

Not tested: Firefox and Safari, screen readers, the API's 409 message in the browser (covered by the API tests in PR #20).

Screenshots: `rv-review-1440.png`, `rv-review-full.png`, `rv-confirm.png`, `rv-approved.png`, `rv-mock-390.png`.

---

## Step 11: Live Python engine, formulas on screen, control sidebar (`b/ui-live-engine`), 2026-12-13

What changed: after PRs #14 to #18 merged, the Dashboard still showed the example goal's figures locally because the app ran on mock data, which has figures for one example goal only. `next.config.ts` now forwards `/api/*` to a local FastAPI when `NEXORA_API_ORIGIN` is set (docs/local-api.md). The outcome chapter gains "How the Python engine computed these figures" (the engine's TVM and Monte Carlo formulas with its inputs and results). A control sidebar (header button or Ctrl + \) holds the plan, navigation, theme and motion switches, Ask Nexora and the data source. Probabilities that round to 0% or 100% now read "Less than 1%" or "More than 99%". Start analysis explains a missing runs route.

Run as: `npm run lint` and `npx tsc --noEmit` clean; API `pytest`: 337 passed, 14 skipped; FastAPI on 127.0.0.1:8000 (Python 3.12 virtualenv, pinned requirements plus uvicorn); live-mode build (`NEXT_PUBLIC_USE_MOCKS=0`, `NEXORA_API_ORIGIN` set) on port 3000; playwright-cli.

| Check | Result |
|---|---|
| Proxy | Pass: `POST localhost:3000/api/v1/plan/preview` answered by FastAPI |
| Goal shown in the outcome | Pass: Setup with 500,000 AED, 10 years, 20,000 today, 1,000 a month, Investments; Dashboard reads "An investment goal of 500,000 AED in 10 years" with engine figures 227,339 / 169,161 / 3,430 a month, goal mark 500,000, horizon 10 years |
| Formula panel | Pass: inputs PV, PMT, G, n, r, i, σ; FV, real value, required saving and Monte Carlo formulas with the engine's inputs; results equal the API response; computed_at shown |
| Setup in live mode | Pass: goal type step, then five questions; review shows the engine's figures for the entered goal |
| Start analysis, live | Expected failure: `POST /api/v1/runs` is not in the API (404), and the screen now says so (handoff A2) |
| Sidebar | Pass: opens from the header (`aria-expanded`), focus moves to its heading, Escape closes and returns focus, Ctrl + \ toggles, Dark theme switch works, Ask Nexora opens the advisor |
| Console | One expected 404 from `POST /runs`; no other errors |

Not tested: the frontend on Vercel with the API service, Firefox and Safari, screen readers.

Screenshots: not added for this step.

---

## Step 10: GARCH volatility with Monte Carlo (`b/engine-garch`), 2026-12-13

What changed:

- **Engine (`nexora/engine/garch.py`).** Fits GARCH(1,1) with Student-t errors (`arch` 9.0.0) to daily returns.
  - The forecast sets the volatility of the first 1 to 3 simulated years (2 by default). After that, the unconditional (long-run) level takes over.
  - It falls back to constant historical volatility, and records why, when:
    - there are fewer than 500 returns;
    - the returns do not vary;
    - the fit raises an error;
    - the optimiser does not converge;
    - a parameter is not finite;
    - the fit is not stationary.
- **Simulation (`nexora/engine/monte_carlo.py`).** New `simulate_with_volatility_path` gives each month its own volatility, on the same seeded draws. `simulate` now calls it with a constant path, and its results are unchanged.
- **Risk measures (`nexora/engine/risk.py`, `measure_risk`).**
  - Historical volatility, the largest fall from a peak, and the daily CVaR.
  - The simulation on the GARCH schedule, plus the constant-volatility baseline.
  - 1-year VaR and CVaR at 95%, from the simulation's own seeded first-year draws.
  - The model's metadata, with `risk:*` engine evidence.
  - The Quantitative Risk agent (`agents/risk.py`) wraps it.
- **Schema.** `RiskMetrics` gains `var_1y_95`, `cvar_1y_95`, `volatility_model` and `baseline`, all optional. `RunState.all_evidence()` now includes the risk records.
- **Dashboard.** The Assumptions chapter has a new "Volatility model" block, read from `run.risk_metrics`. It shows:
  - the model, with a "Fallback" tag and the reason when the fallback was used;
  - the series and fit window;
  - current and long-run volatility;
  - how the simulation uses them;
  - 1-year VaR and CVaR;
  - the largest fall from a peak;
  - the goal probability against the baseline.

  Each figure comes with its engine evidence. Until a run returns a volatility model, the block says "Reported by the full analysis; none returned yet."

How it was run:

- **Web.** `npm run lint` and `npx tsc --noEmit` clean. `npm run build` passed with and without `NEXT_PUBLIC_USE_MOCKS=1`.
- **API tests.** `pytest`: 337 passed, 14 Postgres tests skipped. This includes 34 GARCH and volatility-path tests and 20 risk tests:
  - the fit recovers a seeded synthetic GARCH-t process (persistence 0.98, ν = 6);
  - every fallback and its reason;
  - the schedule reverting to the long run after a volatile spell;
  - a constant path reproducing `simulate` exactly;
  - VaR against the lognormal closed form;
  - seeded determinism;
  - the evidence records;
  - the agent's choice of series.

  `ruff check` clean.
- **Browser.** Playwright MCP in headless Chromium at 1440 × 900 and 390 × 844. The real API ran behind the proxy from step 7.
- **Forced responses.** The local API has no `/runs` route yet, so the run states were forced in the browser:
  - `POST /api/v1/runs` and `GET /api/v1/runs/{id}` were answered with `page.route`;
  - the `RunState` JSON came from the real engine: `run_risk` on a synthetic GARCH-t series of 500 returns, plus a 320-return series for the fallback;
  - the series is labelled `SYNTHETIC-TEST` so nobody reads it as market data.

| Check | Result |
|---|---|
| Mock mode, no run | Pass at 1440: "Volatility model" with "Reported by the full analysis; none returned yet." |
| Mock mode, after Start analysis | Pass at 390: the mock run has no risk metrics, so the block still shows only the placeholder; no figure is made up |
| API mode, run without risk metrics | Pass at 1440 (forced, stage `research`): the placeholder |
| API mode, GARCH | Pass at 1440 and 390 (forced): "Model output" GARCH(1,1) with Student-t errors; SYNTHETIC-TEST, 500 daily returns up to 11 Dec 2026; 12.9% now, 13.8% long run; "The first 2 simulated years follow the forecast, then the long-run level."; VaR 14.3%, CVaR 19.1%, largest fall 13.4%; 26% with the model and 26% at constant volatility (25.9% in the evidence) |
| API mode, fallback | Pass at 390 (forced): a "Fallback" tag, "Only 320 daily returns; GARCH needs at least 500.", 14.6% for both volatilities, "Every simulated year uses the constant historical volatility.", and no baseline row |
| Evidence | Pass: 5 chips with GARCH, 4 with the fallback. Each opens on the engine source ("Nexora engine: Monte Carlo simulation (10,000 paths, seed 42). Published by Nexora AI."), the engine's own claim as the method, the computation time in UTC, and "None. The engine computed this figure" for the link |
| Earlier goal | Pass at 1440 (forced run for AED 2,000,000, Setup goal AED 1,500,000): the comparison row is tagged "For your earlier goal" |
| Phone 390 | Pass: no horizontal overflow |
| Disclaimer | Pass: on every page checked |
| Console | No errors. One warning, `THREE.Clock … deprecated`, comes from the three.js provenance map already on `main` |

Fixed during testing:
- `np.std` of a constant series is not exactly zero, so "the returns do not vary" now checks the range.
- The evidence chips repeated the method twice, so they now show only the engine's claim.

Not tested:
- a real ADX or DFM price series (none connected yet);
- `GET /runs/{id}` from the real API (the route does not exist yet);
- Firefox and Safari;
- screen readers;
- the Vercel preview, including the larger Python bundle with `arch`, `pandas` and `statsmodels`.

Screenshots: `g4-garch-1440-mock-placeholder.png`, `g4-garch-390-mock-placeholder.png`, `g4-garch-1440-api-pending.png`, `g4-garch-1440-api-garch.png`, `g4-garch-1440-api-var-evidence.png`, `g4-garch-390-api-garch.png`, `g4-garch-390-api-fallback.png`, `g4-garch-1440-api-earlier-goal.png`.

---

## Step 9: Ask Nexora, the advisor chat (`b/advisor-chat`), 2026-12-13

What changed:

- **API route.** `POST /api/v1/assistant/messages`:
  - takes the goal, its type, the conversation and an optional run id;
  - answers in JSON, or as Server-Sent Events with `Accept: text/event-stream`.
- **How it answers.** A fixed router sends each question to read-only tools:
  - preview figures;
  - TVM;
  - a new timing comparison (`nexora/engine/timing.py`: invest now, phase in, wait, cash reserve first, on the same seeded paths);
  - the run's evidence store;
  - the dataset catalogue;
  - a news stub that says it is unavailable.
- **Guardrail.** Security picks, trades, guarantees and tax or legal advice get a polite decline.
- **Numbers.** Every number in an answer is an engine figure with its evidence. A language model may add one digit-free paragraph, only when a key is set.
- **Rate limit.** 10 questions a minute per client, then `429` with `Retry-After`.
- **Launcher and panel.** A launcher, "Ask Nexora", sits at the bottom right of every page. It opens a non-modal side panel (`role="dialog"`) with:
  - the advisor orb in the header: a Fibonacci sphere of dots;
  - a question-and-answer transcript;
  - figures tagged "From the engine", each numbered to an evidence chip;
  - option cards for invest or wait;
  - suggested questions grouped by goal type and topic;
  - loading, error and empty states;
  - the disclaimer in the footer.
- **Mock mode.** The reply only repeats the mock preview's figures, labelled with the goal they belong to and with their evidence as it stands. It says that answers and recommendations need the live API.

How it was run:

- **Web.** `npm run lint` and `npx tsc --noEmit` clean. `npm run build` passed with and without `NEXT_PUBLIC_USE_MOCKS=1`.
- **Real API.** The same proxy setup as step 7.
- **Browser.** Playwright MCP in headless Chromium at 1440 × 900 and 390 × 844.
- **API tests.** `pytest`: 283 passed, 14 Postgres tests skipped. These include 16 timing-engine tests and 81 assistant tests: topics, guardrail, model filter, evidence store, 422s, SSE, rate limit, and the routing of every suggested question. `ruff check` clean.

| Check | Result |
|---|---|
| Launcher | Pass: bottom right on Home, Setup and Dashboard; the footer keeps room for it, so it never covers the motion toggle |
| Open | Pass: the panel slides in from the right; focus lands in the question box; the page behind stays usable |
| Esc | Pass: Esc closes the panel and focus returns to "Ask Nexora" |
| No goal yet | Pass: "Set up a goal first" with a link to Setup; sending shows "Set up a goal first, so the engine has figures to work with." |
| Suggested questions | Pass: "For your retirement goal" (or the chosen type) first, then Goals, Invest or wait, TVM, Datasets, News, Agent evaluations. Each group is a labelled `role="group"` |
| Mock reply | Pass: a "Mock data" tag, "Mock mode can't answer questions: answers and recommendations need the live API", 36% / 82% / AED 951,708 / AED 2,648 labelled "for the example goal". The chips read "…: a fixed example figure. The engine did not compute it"; the date shows "Not provided by the API" and the link "None given." |
| Real API, goals | Pass: 47% / 86% / AED 529,121 / AED 1,869 for AED 500,000 in 15 years, the same as Setup's preview. Chip 1 opens on the Monte Carlo source, dated "13 Dec 2026, 08:54 UTC" |
| Real API, invest or wait | Pass: for an emergency fund of AED 60,000 in 3 years, four option cards (73% / 72% / 69% / 69%), each with its trade-off, three figures and its evidence; the liquidity note for emergency funds; "These are scenarios from the engine, not a recommendation" |
| Real API, TVM | Pass: "Explain compound interest for my plan" gives the required saving, required return, crossing year and horizon values, each with its own chip |
| Refusal | Pass: "Which stocks should I buy?" is tagged "Declined: regulated advice" and offers what it can answer instead; no figures |
| Streaming | Pass: the request sends `Accept: text/event-stream`; "Reading your question" shows while waiting; the orb speeds up |
| Errors | Pass, with responses forced in the browser: 429 shows "That was a lot of questions in a short time. Wait a minute, then try again."; an SSE `error` event shows "The server ran into a problem…"; a network failure shows "Nexora could not reach the server…". "Try again" recovers |
| Goal changed | Pass: after editing the savings goal, the earlier answer is tagged "For your earlier goal" |
| Orb motion | Pass: frames 0.9 s apart differ while idle; identical with "Pause motion"; identical under reduced motion. The panel's slide-in animation is `none` under reduced motion |
| Phone 390 | Pass: the panel fills the width; no horizontal overflow in the panel or the page |
| Console | No errors except the two deliberately forced failures (429, network) |

Fixed during testing:
- Long evidence names widened the panel, so every grid in it now uses `minmax(0, 1fr)`.
- A paragraph of bullets showed its first bullet as plain text.
- The empty state scrolled to the bottom on open.
- Evidence chips with the same source looked identical, so they now show their claim.

Not tested:
- a language model (no `AI_GATEWAY_API_KEY` here);
- Firefox and Safari;
- screen readers;
- the Vercel preview;
- the rate limit across several server instances.

Screenshots: `g3-advisor-1440-no-goal.png`, `g3-advisor-1440-empty-mock.png`, `g3-advisor-1440-mock-reply.png`, `g3-advisor-390-mock-reply.png`, `g3-advisor-390-launcher-footer.png`, `g3-advisor-1440-api-goals.png`, `g3-advisor-1440-api-invest-or-wait.png`, `g3-advisor-1440-api-error.png`, `g3-advisor-1440-api-earlier-goal.png`, `g3-advisor-390-api-empty.png`, `g3-advisor-390-api-tvm.png`, `g3-advisor-390-api-refusal.png`.

---

## Step 8: Goal types (`b/setup-goal-types`), 2026-12-13

What changed: `Goal` has a required `goal_type` (`retirement`, `education`, `investments`, `business_expansion`, `emergency_fund`, `equipment_purchase`) in the API schema and in `lib/api/types.ts`. A missing or unknown type is a 422 on `goal_type`. It is kept in `RunState.goal` and the consent store, and it does not change any figure. Setup starts with "What are you planning for?": six radio cards in the risk step's pattern, each with its own dot icon (`goalTypeIcons` in `components/dots/shapes.ts`). Only the chosen card and the one under the pointer or focus animate. The amount, horizon and position questions and their help use the type's wording (`lib/goal-types.ts`). No amounts or horizons are suggested: the horizon quick picks are unchanged and the same for every type. The type shows in the review step ("Planning for", with its own Edit), in the Dashboard statement ("A retirement goal of …") and in the goal-mismatch panel.

Run as: `npm run lint` and `npx tsc --noEmit` clean; `npm run build` with and without `NEXT_PUBLIC_USE_MOCKS=1`; the real-API runs used the same proxy setup as step 7. Playwright MCP in headless Chromium at 1440 × 900 and 390 × 844. API: `pytest` 186 passed (14 Postgres tests skipped), `ruff check` clean.

| Check | Result |
|---|---|
| First step | Pass: "What are you planning for?", "Step 1 of 6", six cards with titles and one line each |
| Empty choice | Pass: Continue shows "Choose what you are planning for." and focus lands on the radio group |
| Keyboard | Pass: arrow keys move the choice between cards (Education to Investments) |
| Wording, Education | Pass: "How much do you want to have for the studies?", "How many years until the money is needed?", "What have you put aside for the studies so far?", each with matching help; the risk question is unchanged |
| Wording, Business expansion | Pass: "How much do you want to have for the expansion?" |
| Review | Pass: "Planning for: Education" with "Edit planning for", which returns to step 1 with Education still chosen |
| Dashboard | Pass: "A retirement goal of 2,000,000 AED in 25 years"; the mismatch panel lists "Planning for: Retirement" |
| Icons | Pass: the chosen card's icon changes between frames; an unchosen, unhovered card does not; "Pause motion" stops the chosen one too |
| Reduced motion | Pass: every icon is drawn as a still frame and two samples 700ms apart are identical |
| Phone 390 | Pass: the cards stack in one column; no horizontal overflow |
| Real API | Pass: the preview request carries `"goal_type":"business_expansion"`; the API answers with that goal's figures (794,177 / 665,111 / 27% / 7,101); a body without `goal_type` returns 422 with `loc` `["body","goal_type"]` |
| Console | No errors (known warnings only) |

Seen, not changed: the dot engine has no listener for a change in the reduced-motion setting, so a loop held still under reduced motion only resumes after the next wake (pointer, choice or reload). This was already the case for every dot field.

Not tested: Firefox and Safari, screen readers, the Vercel preview.

Screenshots: `g2-setup-goal-type-1440.png`, `g2-setup-goal-type-chosen-1440.png`, `g2-setup-goal-type-cards.png`, `g2-setup-goal-type-visual-education.png`, `g2-setup-review-type-1440.png`, `g2-setup-goal-type-390-reduced.png`, `g2-dashboard-type-1440.png`, `g2-dashboard-api-type-1440.png`.

---

## Step 7: Outcome mismatch fix (`b/dashboard-goal-mismatch`), 2026-12-13

What changed: the mock preview always answers for the example goal (the base case, 1,000,000 AED over 20 years) and echoes it, so for any other Setup goal the Dashboard header showed the person's goal while the outcome, provenance and assumptions chapters showed the example goal's figures under labels such as "against your goal" and "Your input". Now `use-dashboard-data.ts` reports `figuresFor` (`your-goal`, `example-goal` in mock mode, `other-goal` for an earlier answer kept while reloading). When it is not `your-goal`, a panel above the chapters names both goals side by side with "Edit your goal" (and "Ask again" with the real API), and every figure label names the goal it belongs to. Setup's quick preview does the same, with an "Example goal" tag instead of "Out of date" in mock mode. The API now has `POST /api/v1/plan/preview`, so with the real API the figures match any goal; its per-figure evidence records give the evidence date. "Edit your goal" reopens Setup on the review step with the goal's inputs.

Run as: `npm run lint` and `npx tsc --noEmit` clean; `npm run build` with and without `NEXT_PUBLIC_USE_MOCKS=1`, served by `next start` on port 3000. Real-API runs: FastAPI on port 8000 (`uvicorn main:app`) behind a local proxy on port 3100 that mirrors the `vercel.json` rewrites (`/api/v1/*` to the API, everything else to Next). Playwright MCP in headless Chromium at 1440 × 900 and 390 × 844. API: `pytest` 180 passed (14 Postgres tests skipped without `TEST_DATABASE_URL`), `ruff check` clean.

| Check | Result |
|---|---|
| Mock, Setup review with 500,000 / 15 years | Pass: "Example goal" tag and "Mock mode only has figures for one example goal"; labels read "Estimated value after 20 years for the example goal", "Probability of reaching the example goal"; no "Out of date" tag; figures not faded |
| Mock, Dashboard with that goal | Pass: header "A goal of 500,000 AED in 15 years"; panel "These figures are for a different goal" with Your goal (500,000, 15 years) beside Example goal (1,000,000, 20 years), differing rows marked "Differs"; "Edit your goal" only, no "Ask again" |
| Mock, outcome labels | Pass: "Estimated value at year 20 against the example goal", goal mark "Example goal 1,000,000", "Monthly contribution needed for the example goal" with no "You entered … a month", Time horizon card "Horizon these figures use 20 years … Your own horizon is 15 years" with an Example goal tag |
| Mock, provenance and assumptions | Pass: input column titled "Example inputs"; caption "… as used for the example goal"; "Matches your goal: Example goal. No. Mock mode only has figures for the example goal." |
| Edit your goal | Pass: Setup opens on "Review your plan" with 500000 / 15 / 20000 / 1500 / Cautious kept |
| Mock, phone 390 | Pass: the two goal cards stack; no horizontal overflow |
| Real API, same goal | Pass: no mock badge; Setup and Dashboard show the engine's figures for 500,000 / 15 years (585,196 / 375,615 / 18% / 2,060); "against your goal", "Goal 500,000", "You entered 1,500 a month"; no panel; Evidence shows "Nexora engine: time value of money. Published by Nexora AI." dated "13 Dec 2026, 08:04 UTC"; Freshness "Computed by the engine on 13 Dec 2026, 08:04 UTC" |
| Real API, earlier answer | Pass (the response's echoed goal was changed in the browser to 800,000 / 12 years to force it): panel names Your goal and Earlier goal (Out of date) with "Ask again"; outcome reads "against your earlier goal", goal mark "Earlier goal 800,000", figures faded; "Ask again" fetched the real answer and the panel went away |
| Console | No errors (the known `THREE.Clock` deprecation and a CSS preload warning from Next only) |

Seen, not changed: on the phone the Menu panel stays open after choosing a destination (the existing `<details>` menu; DESIGN.md already notes base-ui would fix its Escape handling).

Not tested: Firefox and Safari, screen readers, the Vercel preview.

Screenshots: `g-setup-example-goal-1440.png`, `g-setup-example-goal-390.png`, `g-dashboard-example-goal-1440.png`, `g-dashboard-example-goal-full.png`, `g-dashboard-outcome-example-1440.png`, `g-dashboard-example-goal-390.png`, `g-setup-api-own-goal-1440.png`, `g-dashboard-api-own-goal-1440.png`, `g-dashboard-api-earlier-goal-1440.png`.

---

## Step 6: Motion pass (`b/ui-interactive`), 2026-12-13

What changed: Zedan found the motion too limited and the Home intro not working. Diagnosis: the hero text was fully on screen from the first frame and the dots only grew in place for half a second, so nothing read as an intro. DataVendor's dot fields turned out to be halftone renderings of moving 3D scenes, so the dot engine was rebuilt to render procedural scenes of Nexora's own every frame, with particle intros, particle morphs and a pointer lens. Choreography follows the choreograph and gsap-scrolltrigger skills.

Run as: `npm run lint` clean; `npx tsc --noEmit` clean; mock-mode production build on port 3000; playwright-cli frame captures at set times after load and during scroll.

| Check | Result |
|---|---|
| Home intro | Pass: blank ground at 120ms; dots converging from scatter at 450ms; headline words rising out of blur at 900ms; full scene with lead and actions by 1.5s; pause control at 2.4s |
| Hero scene | Pass: evidence blocks drift out of the depth, seven streams draw in and carry violet pulses into a turning core; the pointer steers the camera and opens a lens in the dots |
| Statement | Pass: words light up with scroll (mid-scrub frame part grey, part ink); the violet line draws under "guesses"; fully lit by mid-screen |
| Evidence lens | Pass: the lens travels between the five sources and the active label inverts; hovering takes it over |
| Facts | Pass: digits roll and land on 7, 9, 1 and 0 (a double-offset bug was found and fixed) |
| Section entrances | Pass: headings rise word by word, leads rise and sharpen, card groups enter in batches with shrinking gaps |
| Agent network | Pass: seven blocks turn around the core with signals out and back; one agent at a time lit violet (first version was too heavy and was scaled down) |
| Choice cards, terrain | Pass: card scenes part around the pointer and the card lifts; the closing terrain rolls toward a pulsing violet point |
| Setup | Pass: the picture stays mounted and its dots jump into each step's shape; each question arrives as a wave from the right on Continue and from the left on Back; risk choice morphs the waves |
| Analysis | Pass: the stage line swaps in on each change; finished markers pop, running markers turn, the waiting marker breathes; running agents carry a cyan trace; filled state rows flash |
| Dashboard | Pass: heading rises; the two dot bars sweep in from the left to scale; figures never move |
| Pause | Pass: "Pause motion" in the hero and footer stops every loop; no long tasks while paused |
| Performance | Pass: 97 frames a second in headless Chromium (software canvas) with no long tasks over 50ms while the hero plays; loops stop off-screen and in hidden tabs |
| Reduced motion | Pass: lead and words at opacity 1 at once; no pause controls (nothing loops); scenes show a still, complete frame |
| Dark theme | Pass: dots turn light on obsidian, violet holds |
| Functional regression | Pass: the step 5 flow (Setup to Analysis to Dashboard) and checks all pass again on the production build |
| Overflow | Pass: none on any route at 1440, 1024, 768 and 390 |
| Console | No errors |

Not tested: frame rate on real hardware and phones (headless numbers are indicative only), Firefox and Safari (`::details-content` height animation falls back to an instant open there), screen readers.

Screenshots: `m-home-intro-frames.png` (six frames, 120ms to 4s), `m-home-scroll-1.png`, `m-home-scroll-2.png`, `m-setup-frames.png`, `m-analysis-dashboard-frames.png`, `m-dark-reduced-phone.png`; the `i-*` screenshots were refreshed by the flow run.

---

## Step 5: Interactive direction and the agent workflow (`b/ui-interactive`), 2026-12-13

What changed: the site follows the interactive direction (`docs/interactive-direction.md`), modelled on the patterns of datavendor.ai and built on the agent workflow file. Light is the default again and dark is opt-in. New: a Home page, a top-header app shell, a halftone dot engine, Setup as a five-step wizard, an Analysis screen that follows the run through the nine workflow steps, and dot bars on the Dashboard outcome.

Run as: `npm run lint` clean; `npx tsc --noEmit` clean; mock-mode production build (`NEXT_PUBLIC_USE_MOCKS=1`) served on port 3000; playwright-cli in headless Chromium.

| Check | Result |
|---|---|
| Setup, empty goal | Pass: Continue shows "Enter the amount you want to reach." and keeps focus on the field |
| Setup, step change | Pass: focus moves to the new question (`h1`); Enter submits the step |
| Setup, horizon quick pick | Pass: "20 years" fills the field with `20` and shows as pressed |
| Setup, Back | Pass: values are kept (monthly contribution still `2,500`) |
| Setup, review | Pass: the API figures 1,718,891 / 951,708 / 36% / 2,648 and the assumptions 8.0% / 3.0% / 15.0% are shown as returned |
| Setup, Edit link | Pass: "Edit time horizon" returns to the horizon question |
| Start analysis | Pass: shows status Queued and the run ID from the API, with "Follow the analysis" |
| Analysis, live stages | Pass: Step 2 (Investor profiling) at 2.5s, Step 3 (Parallel research) at 8.5s with three research agents running, Step 8 (Your review) after 22s |
| Analysis, step track | Pass: steps 1 to 7 finished, step 8 waiting, step 9 pending; "Your review is next" panel shown |
| Analysis, no run | Pass: empty state "No analysis is running." with a link to Setup |
| Dashboard | Pass: goal statement "A goal of 1,000,000 AED in 20 years"; figures as returned; dot bars to scale on the shared axis |
| Dashboard chapter rail | Pass: "Outcome against the goal" is current at the top of the page (was previously none) |
| Home controls | Pass: hero Pause sets `aria-pressed="true"`; the walkthrough pauses; the FAQ opens from the keyboard |
| Dark theme | Pass: canvas `rgb(8, 11, 18)`; dots turn light; switching back restores light |
| Reduced motion | Pass: no walkthrough control and no auto-advancing step; dots appear assembled |
| Keyboard order | Pass: skip link, wordmark, Setup, Dashboard, Analysis, theme toggle, Exit, then the first field |
| Overflow | Pass: none on `/`, `/setup`, `/analysis` and `/dashboard` at 1440, 1024, 768 and 390 |
| Console | No errors |

Not tested: Firefox and Safari, screen readers, frame rate of the dot fields on real hardware, the Vercel preview, and a real API (the mock advances stages on a timer and returns no agent outputs).

Screenshots: `i-home-1440.png`, `i-home-steps.png`, `i-home-dark.png`, `i-home-390.png`, `i-setup-step1.png`, `i-setup-step4.png`, `i-setup-review.png`, `i-setup-390.png`, `i-analysis-early.png`, `i-analysis-research.png`, `i-analysis-review.png`, `i-dashboard-1440.png`, `i-dashboard-full.png`.

---

## Step 4: Design 2.0, dark spatial with neon state signals (`b/ui-dark-spatial`), 2026-12-13

What changed: dark-first tokens from design-spec 2.0, the neon state language, role tokens, top rims, the 3D map's cyan draw and trace, and the theme toggle inverted (dark default, light opt-in). Run as: `npm run lint` clean; mock-mode production build on port 3000; playwright-cli.

| Check | Result |
|---|---|
| Default theme | Pass: dark, canvas `rgb(8, 11, 18)`; toggle reads "Light theme", `aria-pressed="false"` |
| Figures stay off-white | Pass: all five dashboard figures computed `rgb(241, 244, 248)` |
| Nav current state | Pass: label off-white, marker violet `rgb(185, 162, 255)` |
| Primary action and risk selection | Pass: `surface-3` fill, off-white text, violet 1px edge; no neon fill |
| Map scroll draw | Pass: frame at 200ms shows cyan paths; at 1.1s they are settled neutral |
| Map trace | Pass: selecting Probability traces its paths in cyan (frame at 120ms mid-trace) with a violet rim on the selection |
| Reduced motion | Pass: map paths complete and neutral at once; no cyan sweep |
| Light theme | Pass: switching gives canvas `rgb(245, 244, 239)`, stored `light`, kept after reload, switches back to dark |
| Overflow | Pass: none at 1200, 768 and 390 |
| Console | No errors (the known `THREE.Clock` warning from `@react-three/fiber` only) |
| Contrast | Every 2.0 text token passes AA on the main plane; `ink-muted` is 4.36:1 on `surface-3`, so it is kept off essential text there |

Not tested: Firefox and Safari, screen readers, frame rate on real hardware, the Vercel preview.

Screenshots: `v2-dashboard-1440.png`, `v2-dashboard-map-drawing.png`, `v2-dashboard-map.png`, `v2-dashboard-map-tracing.png`, `v2-dashboard-map-traced.png`, `v2-dashboard-map-reduced.png`, `v2-dashboard-390.png`, `v2-setup-1440.png`, `v2-setup-light-1440.png`.

---

## Step 3: Light and dark theme toggle (`b/ui-theme-toggle`), 2026-12-13

What was built: a "Dark theme" toggle button in the top bar on every page (`aria-pressed`, drawn sun and moon icons). The dark tokens come from `docs/dark-spatial-direction.md` section 2; light stays the default. The choice is stored under one `localStorage` key, `nexora-theme`, and applied by a tiny inline script before first paint. The 3D map re-reads its colours when the theme changes. Also added: the design-direction document itself (no code).

Run as: `tsc` and `lint` clean; mock-mode production build served on port 3000; playwright-cli.

| Check | Result |
|---|---|
| Default | Pass: light, `aria-pressed="false"`, canvas `rgb(245, 244, 239)` |
| Toggle on | Pass: `data-theme="dark"`, canvas `rgb(11, 12, 16)`, stored `dark`, `aria-pressed="true"` |
| Reload | Pass: still dark (the boot script applied it before hydration) |
| Toggle off | Pass: light, stored `light` |
| 3D map in dark | Pass: plates and paths in dark tokens (screenshot) |
| Contrast | Off-white ink 15.2:1, cool grey 7.7:1, lavender 8.4:1, crimson 5.2:1 on charcoal; control edges 4.6:1 |
| Console | No errors (the known `THREE.Clock` warning only) |

Not tested: a theme flash on slow devices (the boot script runs first, but was not measured), Firefox and Safari.

Screenshots: `dashboard-dark-1440.png`, `dashboard-dark-1440-map.png`, `setup-dark-1440.png`.

---

## Step 2: Dashboard (`b/ui-dashboard`), 2026-12-13

What was built: `/dashboard`, desktop-first as Zedan asked, with four chapters (outcome against the goal, how the estimate is built, plan options, assumptions and freshness), a sticky "On this page" rail, GSAP motion and a three.js provenance map. The new packages, all approved by Zedan: `gsap`, `@gsap/react`, `three`, `@react-three/fiber` and `@types/three` (dev).

Run as: `npx tsc --noEmit` and `npm run lint`, both clean. `npm run build` with and without `NEXT_PUBLIC_USE_MOCKS=1`, then `next start --port 3000`. The FastAPI service was not running.

### Mock mode

| Check | Result |
|---|---|
| Figures | Pass: 1,718,891 · 951,708 · 36% · 2,648 · 20 years, exactly the mock values; nothing is computed in the browser |
| Goal source | Pass: with no Setup in this tab, the base case shows with an "Example scenario" note |
| Setup → Dashboard | Pass: goal 1,200,000 and Bold carried over in memory; the figures are marked "Out of date" (the mock only knows the base case); options show "Queued" and the run ID read back from `GET /runs/{id}` |
| Outcome instrument | Pass: two bars on one AED axis with the goal mark; values and labels are text, the bars are hidden from assistive tech |
| Evidence | Pass: every figure and assumption has an Evidence disclosure (source, method, date marked missing, link, status) |
| Provenance map (WebGL) | Pass: the canvas renders in headless Chromium (SwiftShader); the paths draw when the chapter scrolls into view (a frame captured mid-draw) |
| Tracing | Pass: selecting Probability highlights its paths and dims the rest; Enter selects, Escape clears; the status line announces the change |
| Connections list | Pass: "List every connection" gives the full structure as text |
| Chapter rail | Pass: each link marks its own chapter, including the short last two, after the page grows |
| Plan options empty state | Pass: explains that options come from the full analysis and links to Setup |
| Freshness | Pass: estimate date "Not provided by the API", the goal match shown, data quality "none returned yet" |
| Console | One warning from a third-party library: `THREE.Clock` deprecated (inside `@react-three/fiber` 9.8.2 with three 0.187). No errors. |

### Real-API mode (mocks off)

| Check | Result |
|---|---|
| No goal | Pass: "There is no plan to show yet" with a link to Setup; no mock data, no mock badge |
| Setup with no backend | Pass: the preview fails (404), so no goal is recorded and the Dashboard stays empty instead of showing anything invented |
| Mock adapter | Pass: its chunk is not referenced by either page |

### Motion and accessibility

| Check | Result |
|---|---|
| Reduced motion | Pass: instrument opacity 1 and bars untransformed immediately; map paths fully drawn with no animation |
| Keyboard | Pass: tab order runs map items → connections list → options link → evidence → chapter rail |
| Widths | No horizontal overflow at 1440, 1280, 1024 and 768. Phone layouts were not tuned for this step, by request |

### Not tested

- Frame rate on real hardware (headless WebGL runs on the CPU).
- Firefox and Safari, screen readers, the Vercel preview.
- Plan options with real `strategy_candidates`: the mock run never returns them, so the tables are type-checked but never rendered with data.

### Screenshots

`dashboard-laptop-1440.png` (first screen), `dashboard-laptop-1440-full.png`, `dashboard-laptop-1440-map.png`, `dashboard-map-drawing.png` (mid-draw), `dashboard-laptop-1440-map-traced.png` (probability traced), `dashboard-from-setup-stale.png`, `dashboard-reduced-motion-map.png`, `dashboard-real-api-empty.png`, `dashboard-laptop-1440-options.png`.

---

## Step 1: Setup screen (`b/ui-setup`)

### Revision 2, 2026-12-13: aligned with the design specification

What changed: the tokens, type, motion and layout now follow `docs/design-spec.md`. That brought in Geist fonts loaded locally, a new app shell (a navigation rail at 1200px and up, a compact menu below), and Setup rebuilt to section 7.1. Setup now has its planning sections, the read-only planning assumptions, a scenario summary that keeps your inputs apart from the model output, an evidence reference on each figure, and an action block that shows the run status the API returns.

Run as: `npm run lint` and `npx tsc --noEmit`, both clean. `npm run build` with `NEXT_PUBLIC_USE_MOCKS=1`, then `next start --port 3000`. The FastAPI service was not running.

#### Mock mode

| Check | Result |
|---|---|
| `/` redirects to `/setup` | Pass |
| Fonts | Pass: Geist is the computed family; `document.fonts.check` is true; no font requests to other hosts |
| Navigation rail (1440) | Pass: Setup is current (`aria-current="page"`, filled marker, accent); the other five say "Not yet" and are not links |
| Base-case preview | Pass: 1,718,891 · 951,708 · 36% · 2,648; assumptions 8.0% / 3.0% / 15.0% a year |
| Your inputs summary | Pass: shows what was typed, tagged User-provided |
| Evidence reference | Pass: source, method, date ("Not provided by the API"), link (none, engine-computed), status (Model output) |
| Stale | Pass: monthly 3,000 shows "Out of date" and figures fade in place; back to 2,500 clears it |
| Loading (`?mock=slow`) | Pass: static placeholders with `role="status"` |
| Error (`?mock=error`) | Pass: "Preview failed", message, Try again |
| Offline (`?mock=offline`) | Pass: "could not reach the server"; footer shows "API: unreachable" |
| Server 422 (`?mock=invalid`) | Pass: message under Savings goal |
| Client validation | Pass: empty goal → focus moves to Savings goal, error text shown, readiness says "Not ready yet" |
| Start analysis | Pass: shows Run status "Queued" read back from `GET /runs/{id}`, plus the run ID |
| Disclaimer | Pass: exact text in the footer |
| Console | Pass: 0 errors, 0 warnings after the full flow |

#### Keyboard and accessibility

| Check | Result |
|---|---|
| Tab order (1440) | Pass: skip link → wordmark → Setup → savings goal → horizon → savings → contribution → risk comfort → exclusions → Start analysis, then back to the start; no trap |
| Compact menu (390) | Pass: focus Menu, Enter opens it with all six destinations, Enter closes it |
| Labels and errors | Each input is labelled and includes its unit for screen readers; errors are linked with `aria-describedby` |

#### Responsive

| Width | Result |
|---|---|
| 1440 | Pass: rail, 7/5 column split, summary pinned |
| 1200 | Pass: rail shown, no overflow |
| 768 | Pass: compact menu, single column, no overflow |
| 390 | Pass: form → summary → action order, no overflow |
| 320 | Pass: no overflow, also with a 15-digit goal |

#### Reduced motion

| Check | Result |
|---|---|
| Page arrival | Pass: `animation-name` is `none` under `prefers-reduced-motion: reduce`, and the arrival animation otherwise |
| Out-of-date fade | Opacity transition kept on purpose, because it carries state |
| Button press scale | Not verified: headless Chromium did not report the `:active` transform in the earlier round; the CSS removes it under reduced motion |

#### Not tested in this revision

- **Real-API mode** (mocks off): checked in revision 1 (preview and runs failed with 404 and showed "not available yet", with no fallback to mocks). Not re-run after the redesign. The API client did not change; only the shell and Setup markup did.
- Screen readers (NVDA, VoiceOver), browsers other than Chromium, real phones, and the Vercel preview.
- Escape does not close the compact menu: it is a native `<details>` element. Enter and Space toggle it.

#### Screenshots (`testing/screenshots/`)

- `setup-laptop-1440.png`: normal state, top of the page; `setup-laptop-1440-full.png`: full page
- `setup-phone-390.png`: top of the page; `setup-phone-390-full.png`: full page; `setup-phone-390-menu.png`: compact menu open
- `setup-laptop-1440-empty.png`, `-loading.png`, `-error.png`, `-stale.png`, `-validation.png`: data states
- `setup-laptop-evidence-open.png`: an open evidence reference

### Revision 1, 2026-12-13: first build (superseded visually)

The first build used tokens derived from the master prompt. It was tested with the same tools and covered every data state, keyboard order, phone overflow and real-API mode; see the git history of this file. Its screenshots were replaced by revision 2.
