# Nexora AI: design implementation notes

The design source of truth is Zedan's specification, kept in this folder as [`docs/design-spec.md`](docs/design-spec.md). This file only records how the specification is implemented and where the implementation has to deviate. When the two disagree, the specification wins; raise the conflict with Zedan.

## Interactive direction (current)

Zedan asked for the whole site to work like datavendor.ai, with Nexora's own concepts, and to follow the agent workflow file. The research and the rules are in [`docs/interactive-direction.md`](docs/interactive-direction.md). In the code:

- **Light is the default again** (ground `#F7F6F3`, white planes, near-black ink, violet `#5B3FC4` accent). The 2.0 dark palette is kept as the opt-in dark theme, stored under `nexora-theme`.
- **App shell:** a white top header with the wordmark, destinations, mock badge and theme toggle; a footer with the four guardrails and the disclaimer. The 2.0 left rail is retired.
- **Dot language:** `components/dots/` draws every illustration as a halftone of Nexora's own subjects (`shapes.ts`). Dots assemble once when they come into view; Home's hero drifts slowly and has a pause button; reduced motion shows them assembled and still.
- **Home (`/`):** hero, statement, the nine-step workflow sequence, the seven agents, two choice cards, FAQ and a closing call to action.
- **Setup:** the estimator pattern. Back, a progress bar and Exit; one question per step; quick picks and option cards; a review step with the inputs, the quick preview with evidence, the planning assumptions and Start analysis.
- **Analysis (`/analysis`):** the nine workflow steps (`lib/workflow.ts`), the orchestrator and seven agent cards with their output contracts, and which parts of the shared state are filled. Status comes only from `GET /runs/{run_id}`; the step a stage belongs to is the frontend's mapping until A4 lands. Selecting a step opens its detail under the sequence (`step-detail.tsx`): the outputs it returned and their evidence count, never figures. After a failure, or before the run is read, steps are described by what the run holds (`step-status.ts`), never as "Not started".
- **Evidence (`/evidence`):** opened from a figure (`?record=<source_id>&from=<figure>`, built by `lib/evidence-link.ts`), it starts with the figure and its record, marked in the list too. Records are tagged External source or Produced by Nexora from `Evidence.url`, and the "Show" filter appears only when both kinds are present. A figure's Evidence disclosure links there only when the run holds that figure's own record (`EvidenceDetail.recordId`).
- **Dashboard:** the outcome bars are drawn as dots, to scale on the same axis, beside the exact figures in text. The other chapters keep their structure on the new tokens.
- **Not copied** from the reference: its colours, yellow mark, illustrations, copy or code.
- **Motion pass (step 6):** the dot engine renders moving scenes every frame (`components/dots/shapes.ts`, `three.ts`), with converge, rise and sweep intros, particle morphs and a pointer lens. Text enters through `components/motion/` (split words, scroll reveal). One site-wide pause (`lib/motion-pref.ts`) stops every loop, from the hero or the footer. Figures from the engine never animate; only product facts (7 agents, 9 steps, 1 revision, 0 trades) roll on counter wheels.

## Design 2.0 (previous): dark spatial instrument, neon as state

`docs/design-spec.md` is now revision 2.0. What changed in the code:

- **Dark was the default** (now the opt-in theme). The tokens in `app/globals.css` follow 2.0 section 3.1: an obsidian canvas `#080B12`, planes `surface-1` to `surface-3` plus `surface-inset`, and off-white ink `#F1F4F8` for every figure. The top-bar toggle now turns on an opt-in **light** theme (the 1.0 warm-paper palette), stored under the same `nexora-theme` key.
- **Neon is a state language** (3.2):
  - violet marks selection, focus, the current destination and the primary action's edge;
  - cyan marks a path while it draws or is being traced, then stops;
  - mint is reserved for backend-confirmed checks (the `confirmed` tag);
  - amber marks provisional, incomplete or out-of-date states;
  - crimson is used for alerts only.
  Neon never touches a figure, an axis or body text, and no state relies on colour alone.
- **Role tokens** keep components theme-agnostic: `--action-*`, `--select-*`, `--nav-current-ink`, `--link`, `--goal-mark`, `--map-*`, `--rule-section`, `--rim` and `--halo-violet`.
- **Planes** get a fine top rim (`--rim`). The only glow is `--halo-violet`: a 1px edge plus a tight, low-opacity halo on the one active control. Nothing glows behind a card.
- **3D provenance map:**
  - the engine is smoked graphite and the other plates are matte;
  - paths draw in cyan when the chapter scrolls in (520ms, motion-spatial) and settle to neutral;
  - selecting an item traces its paths in cyan over 240ms, with a violet rim on the selection;
  - any pointer or key input finishes the draw at once, and reduced motion shows the finished state with no sweep.
- **Not used in the product:** the violet atmospheric field. 2.0 allows it only behind a hero or launch stage, and it must never sit behind figures or evidence text; the map carries both.

Skills for this round: design-taste-frontend (filter), premium-website-workflow (structure, then motion, then polish). threlte-3d and theatre-js-animation were loaded but not applied: both are Svelte-only, so they would mean rewriting the app in SvelteKit. Their React equivalents already in the project do the same jobs (`@react-three/fiber` for 3D, GSAP timelines for sequenced motion). `/learn-taste` can only be run by Zedan.

## Where things live

| Spec section | Implementation |
|---|---|
| 3.1 colour tokens | `app/globals.css`, names kept as in the spec (`--canvas`, `--ink-primary`, `--accent`…) |
| 4.1 typefaces | Geist Sans and Geist Mono via `next/font/local` in `app/layout.tsx` |
| 4.2 type scale | `--type-*` tokens; phone sizes step down once below 768px |
| 4.3 numbers | `.num` class (tabular, lining); formatting in `lib/format.ts` |
| 5 grid and breakpoints | `--content-max` 1360px, `--page-margin` (40–64px on desktop), 12 columns and 24px gutter on Setup |
| 5.2 / 6.1 app shell | `components/shell/` |
| 6.3 evidence reference | the Evidence disclosure on each figure in `app/setup/_components/scenario-summary.tsx` |
| 6.4 provenance | `components/tag.tsx`: input, evidence, model, assumption, provisional, stale, alert |
| 6.8 action block | `app/setup/_components/start-analysis.tsx` |
| 7.1 Setup | `app/setup/` |
| 8.2 motion tokens | `--motion-*` and `--ease-*` in `app/globals.css` |

## Fonts (4.1)

The spec prefers Geist and forbids new font dependencies and remote font fetches. The installed `next` package already ships Geist and Geist Mono (`node_modules/next/dist/next-devtools/server/font/`, SIL Open Font License 1.1, variable weights 400–600). `app/layout.tsx` loads those files with `next/font/local`: no new dependency, no network request at build or run time. If a Next.js upgrade moves the files, the build fails loudly at that import.

## Deliberate deviations, for Zedan to confirm

1. **`ink-muted` is not used for essential text.** It measures 3.4:1 on `canvas` and 3.7:1 on `surface`, below the 4.5:1 that WCAG 2.2 AA (spec section 11) requires for 11–14px text. Metadata, help text and timestamps use `ink-secondary` (5.7:1) instead. `ink-muted` is used only for non-text edges.
2. **Form control edges use `ink-muted`, not `rule-strong`.** WCAG 1.4.11 needs 3:1 for input boundaries; `rule-strong` is 1.8:1 on `surface`. The alias is `--control-edge`. `rule-strong` is still used for the segment dividers and the menu panel.
3. **Planning assumptions are read-only on Setup.** Spec 7.1 lists expected return, inflation and volatility as percentage inputs, but also says to match the API contract. `Goal` has no fields for them, so they are shown as "Supplied by Nexora" values taken from the preview response. Making them editable needs request A9 in `PART_A_HANDOFF.md`.
4. **Unavailable product areas.** Spec 6.1 asks for all six destinations but not to show unavailable ones as available. Areas without a route yet are listed with a dashed marker and "Not yet", and are not links.

## Provenance on screen (6.4)

| Kind | Look | Used for |
|---|---|---|
| User-provided | white, solid edge | the "Your inputs" summary |
| External evidence | `accent-soft`, accent edge | sourced facts (later screens) |
| Model output | `surface-subtle` | engine figures in the preview |
| Supplied by Nexora | `surface-raised`, muted edge | platform assumptions |
| Provisional | dashed edge, no fill | fields the API does not provide yet (for example evidence dates) |
| Out of date | dashed dark edge | figures returned for different inputs |
| Alert | `alert-soft`, alert edge | failures and errors only |

Every tag carries its word; no state is shown by colour alone.

## Motion (8)

- Setup arrival: one opacity and 6px rise over `motion-standard` (240ms, emphasis curve). Removed under reduced motion.
- Validation: control edges change colour over `motion-fast` (160ms); the error text and focus move immediately.
- Out-of-date figures fade to 50% opacity in place over 240ms. They never move, and numbers never count.
- Button press: `scale(0.98)` over `motion-instant`; removed under reduced motion.
- No loops, no pulsing skeletons, no scroll effects.

## Dashboard (7.2)

- **Hierarchy:** the goal statement (Display size), then the outcome instrument, then key figures, then how the estimate is built, the options, and the assumptions with freshness.
- **Signature:** the outcome instrument. The goal is a fixed accent mark and the two estimates are bars on one AED axis. Bar lengths are drawing geometry only; no derived number is shown.
- **3D provenance map:** a three.js scene (`@react-three/fiber`, orthographic, on-demand rendering, no idle motion). Inputs, assumptions, the engine and the estimates are machined plates; paths lift toward the viewer, and paths that skip a column pass behind it. The structure comes only from the engine signatures in tech-stack section 6.1 and `InvestorProfile`. HTML labels sit on top and carry all content, keyboard control and the no-WebGL fallback; "List every connection" gives the same structure as text.
- **Motion (GSAP, `lib/gsap.ts`):** CustomEase reproduces the 8.2 curves exactly. There are three moments: the figure group's reveal when data arrives (360ms), the instrument registering once when scrolled into view (goal mark, then bars), and the map's paths drawing once in workflow order. The chapter rail follows native scroll. There is no pinning, no scroll-jacking and no number counting, and reduced motion shows every final state at once.
- **Desktop-first by request:** no horizontal overflow at 768 and up; phone layouts are not tuned yet.

## Skills applied, and what was declined

| Skill | Applied | Declined, and why |
|---|---|---|
| apple-design | Wayfinding rail, size-specific tracking, press feedback | Translucent glass chrome (spec 2.1 bans glassmorphism) |
| build-light-3d-ui, light-3d-design-system | Lazy 3D behind an HTML layer, text fallback, disposal, shape encodes kind, tokens only | Glass surfaces, bloom, idle auto-rotate (spec 8.1: no idle motion) |
| design-taste-frontend, hallmark | Tokens only (the menu shadow is now a token), `overflow-x: clip`, no eyebrows, no invented figures, 44px targets | Marketing-page rules (hero, photo counts, word budgets): this is an app screen |
| emil-design-eng, animate, ask-emil | Gate every animation on purpose; transform and opacity only; strong ease-out; press scale; reduced motion | Animating numbers |
| pick-ui-library | Reviewed; base-ui would fix Escape on the compact menu | Not installed: not approved this round |
| premium-website-workflow | Structure, then motion, then polish, checked in the browser | Lenis smooth scroll (spec 8.4: native scrolling) |
| gsap-react | `useGSAP` with scope, `contextSafe` patterns, `matchMedia` for reduced motion, cleanup | ScrollTrigger pinning and scrub |

## Dark theme

An opt-in dark theme (the toggle in the top bar) overrides the colour tokens under `:root[data-theme="dark"]`, using the surfaces and inks in `docs/dark-spatial-direction.md` section 2. Light remains the default required by design-spec section 3. In dark, lavender takes the accent's job (focus, selection, primary action) and crimson is the alert colour; financial figures stay off-white. The showcase's purple atmospheric field and spatial drift are not used in the app.

## Brand mark

Spec section 9 describes an original N monogram, but no approved mark file exists yet. The shell shows the wordmark as text and the favicon is intentionally empty.

## Launch introduction (9)

The film's sources are in `ident/` (see its README); the player is `components/ident/`.

- **Wordmark only.** It ends on the NEXORA AI wordmark in Geist, with no invented mark. When a mark is approved, it goes into the last scene and the film is rendered again.
- **Stage and colour.** The stage is the dark canvas `#080b12`. The player is always dark, whatever the theme, so the letterbox is the same colour as the film. Cyan traces convergence and lavender marks the locked edge, as in the dark theme.
- **Once per page load.** It plays on the first load of the home page only, muted. Keeping "seen" across reloads needs approval (9.5), so for now a reload of the home page replays it.
- **Captions.** The page draws them, not the video, so they stay readable on a phone, where the film is only a band across the middle of the screen.
