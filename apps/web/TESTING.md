# Frontend testing log

Browser checks run after every implementation step with Microsoft's `playwright-cli` (`npm i -g @playwright/cli`, version 0.1.26), the command-line form of Playwright MCP, driving headless Chromium. It is installed globally, not in this project. Only what is written here was tested; anything not listed was not.

Viewports used throughout: laptop 1440 × 900, phone 390 × 844.

---

## Step 1: Setup screen (`b/ui-setup`), 2026-12-13

### What was implemented

- Design tokens and base styles (`app/globals.css`, `DESIGN.md`), self-hosted Inter and IBM Plex Mono.
- Shared layout: skip link, header with the mock-data badge, footer with the disclaimer and the API health line.
- Typed API client for all seven `/api/v1` routes, schema types, error handling, mock adapter (`lib/api/`).
- Setup screen at `/setup`: goal form with validation, live plan preview with sources, start analysis. `/` redirects to `/setup`.

### How it was run

- `npm run lint`: no errors or warnings.
- `npx tsc --noEmit`: no errors.
- `npm run build`: succeeded with `NEXT_PUBLIC_USE_MOCKS=1` and without it.
- Served with `next start --port 3100` (production build). The FastAPI service was not running, because `vercel dev` was not used.

### Mock mode (`NEXT_PUBLIC_USE_MOCKS=1`)

| Check | How | Result |
|---|---|---|
| `/` redirects to `/setup` | open `/`, read `location.pathname` | Pass: `/setup` |
| Page title | `document.title` | Pass: "Set up your goal · Nexora AI" |
| Empty state | load with an empty form | Pass: explains what to fill in, no figures |
| Normal preview | fill AED 1,000,000 / 20 years / 50,000 / 2,500 / Balanced | Pass: 1,718,891 · 951,708 · 36% · 2,648; assumptions 8.0% / 3.0% / 15.0% |
| Figures match the mock exactly | compare with the base-case table | Pass. No figure is calculated in the browser |
| Source for each figure | open each `Source` disclosure | Pass: source, method, date ("Not provided by the API"), link |
| Stale state | change the monthly amount to 3,000 | Pass: "Updating…" then "Out of date" notice; figures fade to opacity 0.55 and stay in place |
| Back to fresh | set the monthly amount back to 2,500 | Pass: notice clears |
| Loading state | `?mock=slow` | Pass: static placeholders, `role="status"`, `aria-busy="true"`; figures arrive after 4 s |
| Error state | `?mock=error` | Pass: "Preview failed", message and "Try again" |
| Try again | click it under `?mock=error` | Pass: loading shows within 100 ms, then the error again (expected for this scenario) |
| Network failure | `?mock=offline` | Pass: "could not reach the server"; footer shows "API: unreachable" |
| Server validation (422) | `?mock=invalid` | Pass: message shown under Goal amount, `aria-invalid="true"` |
| Client validation | clear Goal amount and press Start analysis | Pass: focus moves to Goal amount; error linked by `aria-describedby` |
| Range check | years = 60, then Tab | Pass: "Choose between 1 and 50 years." |
| Start analysis | press with valid inputs | Pass: mock run ID shown; no approval, trade or investment action exists |
| Disclaimer | footer text | Pass: "Decision support only. Not regulated financial advice." |
| Console | read after a full flow | Pass: no errors or warnings (an earlier `/favicon.ico` 404 was fixed) |
| Failed requests | network list | Pass: none |

### Real-API mode (no `NEXT_PUBLIC_USE_MOCKS`)

| Check | Result |
|---|---|
| No mock badge | Pass |
| No fallback to mock data | Pass: `POST /api/v1/plan/preview` and `POST /api/v1/runs` returned 404 (the routes don't exist yet); the screen shows "This part of the service is not available yet." |
| Mock figures not loaded | Pass: the mock adapter is a separate chunk loaded only in mock mode |
| Console | 1 expected error: `GET /api/v1/health` 404, because the API service was not running |

### Keyboard and accessibility

| Check | Result |
|---|---|
| Tab order | Pass: skip link → wordmark → goal amount → years → savings → monthly → risk comfort → exclusions → Start analysis, then back to the start; no trap |
| Skip link | Pass: visible on focus, moves focus to `main` |
| Risk comfort radios | Pass: arrow keys move the selection (Cautious → Balanced) |
| Focus indicator | Pass: 2px outline on the input group (computed `outline-style: solid`) |
| Labels | Every input has a label; amount fields include the unit for screen readers |
| Live regions | Preview notices and run status use `aria-live="polite"`; errors use `role="alert"` |

### Responsive

| Check | Result |
|---|---|
| Phone layout | Pass: one column, in the order form → preview → Start analysis |
| Horizontal overflow at 390 px | Pass: `scrollWidth` = 390, with a source open and with a 15-digit goal and a long unbroken exclusion |

### Reduced motion

| Check | Result |
|---|---|
| Emulation applies | Pass: `prefers-reduced-motion: reduce` matched after `set-reduced-motion reduce` |
| Stale fade | Present in both modes: `opacity 0.2s` (opacity carries state, so it stays) |
| Button press scale | **Not verified.** `getComputedStyle` showed `transform: none` while the mouse was held down, in both normal and reduced mode, so the press effect could not be observed headless. The CSS removes it under reduced motion. |

### Not tested

- Against the real FastAPI service: `/plan/preview` and `/runs` don't exist yet (see `PART_A_HANDOFF.md`, A1 and A2).
- Screen readers (NVDA, VoiceOver): only the accessibility tree was read.
- Browsers other than Chromium; real phones.
- The Vercel preview deployment.

### Screenshots

In `testing/screenshots/`:

- `setup-laptop-1440.png`: normal state, laptop
- `setup-phone-390.png`: normal state, phone viewport; `setup-phone-390-full.png`: full page
- `setup-laptop-1440-full.png`: full page, laptop
- `setup-laptop-1440-empty.png`, `-loading.png`, `-error.png`, `-stale.png`, `-validation.png`: data states
- `setup-laptop-source-open.png`: source detail for the probability
- `setup-laptop-1440-real-api-unavailable.png`: real-API mode without a backend

A screenshot shows how a state looked. It is not proof of behaviour; the tables above are.
