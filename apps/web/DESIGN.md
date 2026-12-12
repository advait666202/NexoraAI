# Nexora AI: design decisions

Zedan owns the design. This file records the concrete values chosen to carry out the art direction in the Part B master prompt (section 5). Where the prompt states a principle, the value below is the implementation of it, open to change by Zedan. The tokens live in `app/globals.css`.

## Posture

Institutional calm, precision, editorial clarity: Swiss financial print paired with a precision instrument. Light-first warm paper. No neon, glassmorphism, gradient meshes, glows, floating orbs or ornamental cards. Product screens are task surfaces: familiar controls, restraint, and the brand lives in precise details.

## Surfaces and lines

| Token | Value | Use |
|---|---|---|
| `--paper` | `#f5f2eb` | Page background |
| `--surface` | `#fbfaf6` | Lifted panels, inputs |
| `--surface-sunk` | `#ede9e0` | Unit wells, source detail, skeletons |
| `--rule` | `#d8d2c5` | Hairlines between rows |
| `--rule-strong` | `#8a8170` | Input and control borders (3.4:1 or more on paper and surface) |

Depth comes from small value steps and 1px hairlines, never from shadows.

## Ink

| Token | Value | Contrast on paper |
|---|---|---|
| `--ink` | `#1b1a17` | 15.6:1 |
| `--ink-2` | `#47433b` | 8.8:1 |
| `--ink-3` | `#635d51` | 5.8:1 (lowest text colour allowed) |

## Semantic colours

Colour is never the only signal: every state also carries a word (the `Tag` component).

| Meaning | Text | Tint | Where |
|---|---|---|---|
| Verified fact (sourced data) | `--fact` `#1d5a45` | `#e2ece6` | Evidence-backed figures (later screens) |
| Assumption | `--assumption` `#7a4c08` | `#f3e8d4` | Inputs Nexora assumed, mock-data badge |
| Estimate / recommendation | `--estimate` `#23457a` | `#e1e7f0` | Engine-computed figures |
| Provisional (low confidence) | `--provisional` `#5b574f` | none, dashed edge | Simulations, missing contract fields |
| Stale | `--stale` `#8a3c10` | `#f4e3d6` | Figures that no longer match their inputs or freshness |
| Error | `--error` `#962828` | `#f5e0dc` | Failures and invalid fields |

All text colours are 6:1 or more on paper and on their tints. Focus ring: 2px `--focus` (`#23457a`), offset 2px.

## Type

- **Inter** (SIL Open Font License) for everything: a neo-grotesk that carries headings, labels, body and data. One family, as product UI should.
- **IBM Plex Mono** (SIL Open Font License) only for identifiers and audit material (run IDs, versions, later formulas). Never as a "technical" costume.
- Both self-hosted by `next/font/google` at build time; the browser never calls Google.
- Fixed rem scale, ratio 1.2: 0.75 / 0.875 / 1 / 1.2 / 1.44 / 1.728 / 2.074 rem.
- Figures use `.num`: tabular, lining numerals, so values keep their width when they change.

## Numbers

- AED amounts: whole dirhams, grouped (`1,718,891`), right-aligned. The currency is named once at the scope that owns it (`Amounts in AED`); inputs show it in their unit well.
- Rates: one decimal (`8.0%`). Probabilities: whole percent (`36%`), because they are simulation estimates.
- Formatting only (`lib/format.ts`). The frontend never calculates a financial figure.
- Numbers never count up, slide or animate. They are replaced in place.

## Space and layout

- 4px base: 4 / 8 / 12 / 16 / 24 / 32 / 48 / 64 px (`--space-1` to `--space-8`).
- Page max width 72rem. Radius 2px everywhere: crisp, not soft.
- Laptop (64rem and up): inputs left, preview pinned right. Phone: one column in reading order.
- More space above a heading than below it. No eyebrows or kickers above headings.

## Motion

The register is a weighted mechanical one: taut arrival, crisp settle, no bounce, no idle movement, no scroll-jacking.

- Curve: `--ease-out` `cubic-bezier(0.23, 1, 0.32, 1)`; durations 150ms (controls) and 200ms (state).
- Only `opacity` and `transform` animate. Out-of-date figures fade to 55% opacity in place; they never move.
- Button press: `scale(0.98)` for 100ms. Hover effects only on devices with a fine pointer.
- Loading uses static placeholders in the exact slots the figures will fill. No shimmer.
- `prefers-reduced-motion: reduce`: no movement; opacity changes stay because they carry state.

## Brand mark

No official Nexora mark exists yet. The header shows the name in text, and the favicon is intentionally empty. The launch ident waits for brand assets or an approved concept.
