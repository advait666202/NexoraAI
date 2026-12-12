# Frontend testing log

Browser checks run after every implementation step with Microsoft's `playwright-cli` (`npm i -g @playwright/cli`, version 0.1.26), the command-line form of Playwright MCP, driving headless Chromium. It is installed globally, not in this project. Only what is written here was tested; anything not listed was not.

Viewports: laptop 1440 × 900 and phone 390 × 844, plus spot checks at 320, 768 and 1200 wide.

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
