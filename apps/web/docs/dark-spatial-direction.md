# FinAI dark spatial showcase: design direction

**Status:** design direction only, no production code. Owner: Zedan.
**Scope:** an atmospheric, dark, 3D spatial showcase of FinAI cash-flow clarity, transfer separation, traceable anomalies and action trade-offs.

**How this relates to the Nexora app.** `design-spec.md` (light-first, goal-based investment planning) still governs the Nexora app, and its section 17 keeps cash-flow and anomaly chapters out of the app. This document is a separate showcase direction. The only part used in the app is the dark ink and surface palette in section 2, which drives the app's opt-in dark theme. The purple atmospheric field and the spatial choreography stay in the showcase.

**Skill filters.** design-taste-frontend was applied as a cutting filter: no gratuitous blur, no overshoot, no competing entrances, no tilt, no fade-in on every section. Its "never violet" rule conflicts with this brief; the brief wins, under the discipline in section 2. `/learn-taste` and `/emil-skills:learn-taste` can only be started by Zedan, so they were not run.

---

## 1. Art-direction thesis

**Light reveals the ledger; it never decorates it.** Darkness is the instrument's housing, depth is how much attention something deserves, and purple is the light source, never paint.

What separates this from generic purple AI slop:

| Generic dark-purple AI site | This direction |
|---|---|
| Purple everywhere: text gradients, buttons, glows on numbers | Purple is light, in two places: one atmospheric field behind the hero stage, and a lavender rim on the plane you are acting on |
| Glass cards with heavy blur stacked on glass | Charcoal planes of real thickness, separated by a grazing rim light and a measured Z gap, never by blur |
| Everything floats, all the time | Only ambient context drifts. Anything you read or touch is locked still |
| A dramatic camera tilt that warps bars and digits | Shallow perspective (at most 4°), and full inspection is exactly 0° |
| Neon green and red tickers | Off-white figures; crimson only for verified negative variance and anomalies |
| AI output that glows with confidence | Provisional AI claims recess, break their edge and lower their contrast |

The tactile referent: **weighted smoked glass sliding along milled rails.** Controlled deceleration, a crisp detent at each stop, zero bounce. The "glass" is the weight and the rails, not the blur.

## 2. Dark surface, light, purple and semantic ink

### Surfaces: obsidian to charcoal, separated by light

| Token | Value | Role |
|---|---|---|
| `ground` | `#0B0C10` | Obsidian. The deepest layer, page background and far context |
| `plane-1` | `#111318` | Background planes (spatial context) |
| `plane-2` | `#14161C` | Midground planes (the cash-flow structure) |
| `plane-3` | `#1B1E26` | Foreground plane (the active figure or claim) |
| `rule` | `#262A33` | Structural hairlines inside a plane |
| `rule-strong` | `#4A505C` | Plane edges and table rules |
| `rim` | a 1px top edge at `rgb(255 255 255 / 0.06)`, grazing from above | Separates planes by light, not by shadow mud |

Rules:
- Each step forward is lighter by one step and nearer in Z. Value and depth always agree.
- Separation comes from the rim and a Z gap. A shadow is used only under the single foreground plane: one soft, offset, low-opacity shadow (`0 24px 48px rgb(0 0 0 / 0.45)`), never a glow.
- No blur on content planes. A `backdrop-filter` is allowed only on the floating chapter rail, under 12px.

### Purple as a lighting system

- **Atmospheric field (exactly one):** a deep violet-to-plum radial falloff (`#2A1B4A` → `#1A1030` → transparent), placed behind and above the hero stage, as if a light sits off-camera. It never sits behind text blocks, tables or ledger rows, and it never animates its hue.
- **Specular edge:** a lavender (`#B9A6F2`) 1px rim on the active plane only, and the focus ring. When the active plane changes, the rim moves with it; it never appears on two planes at once.
- **Banned:** purple on numbers, gradient text, purple buttons in a row, purple on charts, any second field.

### Semantic ink

| Ink | Value | Contrast on `plane-2` | Carries |
|---|---|---|---|
| Off-white | `#ECEBE7` | 15.2:1 | Every financial figure, headings, primary text |
| Cool grey | `#A3A9B3` | 7.7:1 | Metadata, labels, axes, dates |
| Muted | `#7A808C` | 4.6:1 | Control edges and inactive states only, never essential text |
| Lavender | `#B9A6F2` | 8.4:1 | Focus, selection, the active rim. Never figures |
| Crimson | `#F0505F` | 5.2:1 | Negative variance and verified anomalies only |

**Provisional AI claims** sit on a recessed plane (one step back in Z and one step darker), with a broken edge (a 1px dashed rule), cool-grey text instead of off-white, and a quiet word: "Provisional: 2 of 3 checks". Never a glow, never crimson, never lavender.

## 3. Z-depth map

| Layer | Z (scene units) | Holds | Motion allowed |
|---|---|---|---|
| Foreground | +40 | The active figure or claim; the selected anomaly; the open trade-off | None while active. Locked |
| Midground | 0 | The cash-flow structure: the inflow, outflow and net planes, the transfer lane | Enters and leaves on chapter thresholds only |
| Background | −80 to −160 | Quiet spatial context: period markers, the atmospheric field, unloaded artifacts | Gentle vertical drift, at most 6px over 8s, out of phase; parallax at most 8px |
| **Flat (0° tilt)** | 0, camera head-on | Full ledger inspection, every table, every row of IDs, dates and amounts | None. Drift and parallax stop entirely |

Camera: shallow perspective at a 1200px perspective distance, at most 4° of tilt in the chapters, and 0° from the moment the ledger opens. Bars, axes and numbers are never rendered on a tilted plane.

## 4. Type and numeric legibility on dark planes

- **Display and narrative:** a sharp neo-grotesk (Geist Sans, already loaded locally in the app).
- **IDs, dates and audit formulas:** a crisp monospace (Geist Mono).
- Light text on dark looks heavier, so weights step down about 50: body 400 becomes 380 where the variable axis allows, and headings 550 become 500.

| Role | Size / line height | Weight | Tracking |
|---|---|---|---|
| Hero figure | 64 / 1.0 | 450 | −0.03em |
| Display | 40 / 1.08 | 500 | −0.025em |
| Chapter title | 28 / 1.15 | 500 | −0.015em |
| Body | 15 / 1.6 | 400 | 0 |
| Label | 12 / 1.35 | 550 | +0.01em |
| Ledger row (mono) | 13 / 1.5 | 400 | 0 |

Numeric rules:
- Tabular, lining figures everywhere (`tnum`, `lnum`), in fixed-width slots: a value can change without moving its neighbours.
- Currency columns are right-aligned to the digit, with negatives as `−12,400` (a true minus sign) in crimson only when the variance is verified.
- `AED` once per scope: the chapter header, summary caption or axis title. Never on rows.
- Off-white figures never sit on the purple field; a figure's plane is always neutral charcoal.

## 5. Scroll chapter storyboard

Native scrolling drives everything; no scroll-jacking. Each chapter snaps its financial state on a threshold rather than tweening numbers through the scroll.

1. **Arrival in depth.**
   - Camera: 3° from above, head-on in yaw.
   - The hero slab rises from Z −40 to 0 and settles in 520ms with the chapter curve. The three figures (Inflow, Outflow, Net) and the variance appear **resolved**, never counted, and hold still.
   - The atmospheric field fades in behind it, once.
2. **Transfer separation.**
   - Crossing the threshold, internal-transfer segments lift from the cash-flow plane to Z +24 (240ms), then slide aside along a rail into a quiet tally plane on the right (360ms).
   - The inflow and outflow figures **switch** to their ex-transfer values at the detent, with a one-line caption saying what changed.
   - Camera unchanged.
3. **Anomaly focus.**
   - The camera reframes 2° and 40px toward one flagged exception.
   - The exception plane comes forward with the lavender rim; neighbouring planes dim to 40% and recede by Z −20.
   - The cited transaction ID (mono) links straight to its row. Next and previous move one exception at a time; there is never a carousel.
4. **Action rehearsal.**
   - A two-state control (Baseline / Proposed) swaps the midground layer: the old layer exits back (Z −20, fade, 200ms) and the new one enters from Z −20 (240ms).
   - The estimated monthly impact and its explicit trade-off sit locked in the foreground and switch at the detent.
5. **Flat ledger release.**
   - On entering full inspection, perspective eases to 0° (360ms), the field fades out, and all drift and parallax stop for good.
   - The ledger is a flat, dense, sortable table. Rows never animate.

## 6. Motion sheet

| Trigger | Intent | Floating | Locked | Feel | Interrupt | Reduced motion |
|---|---|---|---|---|---|---|
| Page ready | Establish the stage | Background planes start drifting | Hero figures | Slab rises 520ms, chapter curve `(0.16, 1, 0.3, 1)`, no overshoot | Any input completes it to the end state at once | Slab rendered in place; depth by value only |
| Scroll past the transfer threshold | Show the distortion | None | Inflow, outflow, net | Lift 240ms, then slide 360ms on a rail, emphasis curve | Scrolling back reverses from the current position; a click jumps to the end state | Transfers appear in the tally with a text marker; no lift |
| Scroll to the anomaly, or Next and Previous | Focus one exception | None | The exception and its evidence | Camera 2°, 40px over 360ms; neighbours dim over 240ms | A new target retargets mid-flight from the current camera | Focus by contrast and rim only; camera fixed |
| Baseline / Proposed toggle | Compare moves | None | The impact and the trade-off | Exit 200ms, enter 240ms, ease-out; a crisp detent | A second toggle reverses the in-flight swap | Instant swap with a 120ms opacity crossfade |
| Enter ledger inspection | Read precisely | Everything stops | Every row | Perspective to 0° over 360ms | Immediate on any key or scroll | Already flat |
| Hover on a row or plane | Acknowledge | None | Content | 160ms rim brighten on fine pointers only | n/a | Same; colour only |
| Ambient | Quiet context | Background only, at most 6px over 8s | Everything readable | Linear, out of phase | Pauses while any chapter animation runs | None |

Global rules:
- Any interaction cancels in-flight choreography immediately and jumps to the end state.
- No number ever tweens.
- Nothing runs longer than 520ms.
- One expressive move per chapter.

## 7. Critique checklist: eight tells of a cheap dark-purple 3D AI site

1. **Purple on the data.** Gradient text, purple numbers or purple chart fills. Purple belongs to light, not ink.
2. **Blur as structure.** Frosted glass stacked on frosted glass, so planes are told apart by smear rather than by value and rim light.
3. **Idle soup.** Every card bobs, figures float, and nothing is ever still enough to read.
4. **Warped readouts.** The camera tilts past about 5°, so axes, bars and digits sit in perspective.
5. **Counting numbers.** Figures spin up through intermediate values on load or scroll.
6. **Glowing certainty.** AI claims shine brighter than the verified facts beside them.
7. **Competing entrances.** Every section fades and slides in on scroll, with stagger on stagger.
8. **Alarm colour as decoration.** Red or crimson used for emphasis, so a real anomaly no longer stands out.

---

## App note: the dark theme toggle

The Nexora app gains an opt-in dark theme built from section 2's surfaces and inks:

- Light stays the default, as `design-spec.md` requires.
- Lavender replaces the green accent for focus, selection and primary actions.
- Crimson is the alert colour.
- No purple field and no drift.
- The choice is remembered on the device (a single `nexora-theme` key, no financial data).
