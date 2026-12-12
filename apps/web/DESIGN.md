# Nexora AI: design implementation notes

The design source of truth is Zedan's specification, kept in this folder as [`docs/design-spec.md`](docs/design-spec.md). This file only records how the specification is implemented and where the implementation has to deviate. When the two disagree, the specification wins; raise the conflict with Zedan.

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

## Brand mark

Spec section 9 describes an original N monogram, but no approved mark file exists yet. The shell shows the wordmark as text and the favicon is intentionally empty.
