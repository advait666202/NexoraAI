# Frontend testing log

Browser checks run after every implementation step with Microsoft's `playwright-cli` (`npm i -g @playwright/cli`, version 0.1.26), the command-line form of Playwright MCP, driving headless Chromium. It is installed globally, not in this project. Only what is written here was tested; anything not listed was not.

Viewports: laptop 1440 × 900 and phone 390 × 844, plus spot checks at 320, 768 and 1200 wide.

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
