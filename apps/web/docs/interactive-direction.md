# Nexora interactive direction (design 3.0 draft)

**Owner:** Zedan. **Status:** requested by Zedan on 2026-12-13: "the whole of it" should follow the interactive style of datavendor.ai, carrying Nexora's own concepts. This document records the research, what Nexora takes from it, what it deliberately does not copy, and how each Nexora screen maps onto it. Where it conflicts with `design-spec.md` (revision 2.0), this direction wins for visual language; 2.0's product rules (no frontend maths, evidence on every figure, the disclaimer, human approval, accessibility) stay in force unchanged.

---

## 1. Research: datavendor.ai (studied 2026-12-13)

### 1.1 Measured system

| Property | Measured value |
|---|---|
| Typeface | Geist and Geist Mono (variable): the same faces Nexora already loads locally |
| Page ground | `#F7F6F3` warm off-white; header and cards white |
| Body ink | `#37352F` at 14px/20px; intro paragraphs 18px/27px in black |
| Display headline | 72px, weight 600, tracking −3.6px (−0.05em), line height 1.0 |
| Section headline | 48px, weight 600, tracking −1.2px, line height 1.1 |
| Wizard question | 30px, weight 600, tracking −0.75px |
| Buttons | 8px radius; primary near-black `#2A2620` with off-white text and a trailing arrow; secondary white with a hairline edge |
| Wizard options | 40px-tall cards, 8px radius, 0.7px hairline at 18% ink (**fails WCAG 1.4.11 for control edges**) |
| Wizard column | 624px, centred |
| Illustration | 7 `<canvas>` elements per page: halftone dot fields |

### 1.2 Interaction patterns

1. **Halftone dot-matrix visuals.** Every illustration is a grid of dots whose size encodes tone. Objects are drawn in dots, one accent colour plus black, on a faint grid of small grey dots. They drift, rotate and morph as you scroll and over time. Numerals can also be drawn in dots ("$150k").
2. **Statement typography.** Large grey sentences where a few key words are black. One sentence contains a live number, and an underline squiggle marks a word.
3. **Product demos that play themselves.** Rounded light panels inside a dotted halo show the product at work: a checkout flow with a cursor clicking, an offer being typed, a request list filling up, an agent query in a dark terminal panel.
4. **Step sequences.** "How it works" is two or three columns. Each has a top progress bar that fills while that step is active (in the accent), a numbered title, one line, and a dot-drawn icon. It auto-advances.
5. **Estimator wizard.** A chrome-less flow:
   - the site's logo centred at the top;
   - a row with Back, a short progress bar and Exit;
   - a small step label ("Estimate your data · 1/3") above one large question;
   - two columns of option cards;
   - a short note on a white footer band.
   One question per step.
6. **Choice cards.** "What do you want to estimate?" shows two large cards, a live dot animation on top and the title with an arrow below.
7. **Dark mega-menu.** Dropdowns open as a near-black panel: items with one-line descriptions on the left, a featured promo on the right.
8. **Listing cards.** A small category line with an icon, a bold title, a description, a small label, a very large figure and an arrow.
9. **Stats.** Two huge numbers under the hero with small grey labels.
10. **FAQ.** Full-width accordion rows separated by hairlines.
11. **Closing CTA.** A centred 72px sentence and a dot-halo emblem.

### 1.3 What Nexora must not copy

- Their logo (yellow hexagon), their yellow accent, their dot-rendered objects (camera, safe, dollar sign, search glass), their copy, their marketplace concepts, their code.
- Their faint control hairlines (fail WCAG 1.4.11).
- Ambient loops on screens where people read financial figures (Nexora 2.0, 8.1: no idle motion in the signed-in app). Ambient dot motion is allowed only on the public home page, pauses off-screen, and stops under reduced motion.
- Any invented figure. Their stats and prices are marketing claims; Nexora shows only API or labelled mock figures.

## 2. Nexora's version

### 2.1 Identity

- **Ground:** `#F7F6F3`. **Planes:** white. **Ink:** near-black `#14130F` for headings and figures; `#37352F` for body text; `#6B675E` for secondary text, which is 5.3:1 on the ground.
- **Accent:** Nexora violet `#5B3FC4`, carried over from 2.0 and adapted for light. It is used for dot accents, progress bars, focus and selection. Never yellow.
- **State colours** (from 2.0, light-adapted): cyan `#0B6F7C` for a path being traced, mint `#1D7350` for backend-confirmed checks, amber `#835400` for provisional, crimson `#A9473D` for alerts.
- **Dark theme:** opt-in from the top-bar toggle. Dots turn light on obsidian, with the 2.0 dark palette.

### 2.2 Dot language (original to Nexora)

One canvas engine (`components/dots/`) draws every illustration as a halftone of Nexora's own subjects:

| Subject | Where |
|---|---|
| Seven signals converging into one structure (the analysis) | Home hero |
| Six goal types: a sun on the horizon (retirement), an open book turning a page (education), a rising path (investments), a block growing a second block (business expansion), a canopy in the rain (emergency fund), two meshed gears (equipment purchase) | Setup, first step: one icon per option card, and the chosen one large above the question |
| A target with concentric rings (the savings goal) | Setup, goal step |
| Rising stacked planes (time horizon) | Setup, horizon step |
| Two columns, today and monthly (your position) | Setup, position step |
| Three amplitude bands, calm to wide (risk comfort) | Setup, risk step |
| Seven stage icons (spec 7.3) | "How Nexora works" |
| A goal line and an estimate bar | Dashboard outcome, mirroring the real figures |
| A sphere of dots on a Fibonacci spiral with a violet band round its equator, turning slowly; it swirls faster and ripples while an answer is on its way (`createAdvisorOrb`) | Ask Nexora panel header |

The Dashboard's dot bars are drawn to scale from the figures the API or the labelled mock returned, on the same axis as the goal mark, always with the exact figure in text beside them. No number is drawn in dots.

### 2.3 Screen mapping

| Nexora area | DataVendor pattern used |
|---|---|
| Home (new, `/`) | 72px hero; dot hero; statement typography; seven-stage step sequence with filling progress bars; choice cards; FAQ; closing CTA |
| Setup | The estimator wizard: Back, progress and Exit; one question per step; option cards; a review step with the quick preview |
| Dashboard | Section-size headline; dot bars next to the exact text figures; the other chapters keep their structure on the new tokens, with the provenance map in the light palette |
| Analysis (new, `/analysis`) | The step sequence, made live: nine steps with a running trace, agent cards and the shared state |
| App shell | White top header: wordmark left, destinations, theme toggle and mock badge right. The 2.0 left rail is retired |
| Ask Nexora (new) | A near-black pill launcher at the bottom right of every page opens a non-modal side panel: the advisor orb, a transcript of questions and answers (no chat bubbles), engine figures with evidence chips, suggested questions grouped by topic and goal type, and the disclaimer |

### 2.4 Motion

Revised after the step 6 motion pass, at Zedan's request for more and richer motion. What DataVendor does, measured on their site: each dot field is a halftone rendering of a moving 3D film (blocks, cubes, a coin), the hero plays an intro film into a full-bleed field and its text fades in after it, a dot grid has a lens that tours labelled points, a statement's numbers roll, a hand-drawn line underlines a word, and step sequences fill progress bars.

Nexora's version, all original scenes drawn in code (no video files, no third-party imagery):

- **Dot engine:** scenes are painted every frame onto the dot grid with a small 3D toolkit (perspective, rotation, shaded faces). Intros: converge (dots fly in from scatter), rise, and sweep. A picture change is a particle morph: dots jump and settle into the new shape. A fine pointer opens a lens that swells and parts the dots.
- **Home intro:** the field converges and the scene pulls in from depth (1.5 to 2.2s) while the headline rises word by word out of blur, then the lead, then the actions. The header stays still.
- **Scroll:** headings rise word by word, blocks rise and sharpen, card groups arrive in batches with shrinking gaps, the statement lights with scroll (scrubbed, never ahead of the reader), and product facts roll on counter wheels. No pinning or scroll-jacking.
- **App screens:** Setup questions arrive in a direction-aware wave and the picture morphs between steps; Analysis swaps the stage line, pops, turns and breathes its markers, and traces running agents; Dashboard bars sweep in.
- **Limits that stay:** figures from the engine never animate; everything is readable without waiting; one site-wide pause stops every loop (WCAG 2.2.2); loops stop off-screen and in hidden tabs; reduced motion shows still, complete frames and no intros.

### 2.5 The agent workflow (from `Nexora_AI_Agent_Workflow.html`)

Built front-end only: the screens show the workflow, they never run it.

| Workflow step | Stage values from the API | Agents |
|---|---|---|
| 1 Goal intake | `queued` | none (the orchestrator receives the goal) |
| 2 Investor profiling | `profiling` | Investor Profiling |
| 3 Parallel research | `research` | Market Research, Fundamental Research, News and Sentiment |
| 4 Quality gate | `quality_gate` | the orchestrator's data-quality check |
| 5 Risk analysis | `risk` | Quantitative Risk |
| 6 Portfolio strategy | `portfolio` | Portfolio Strategy |
| 7 Validation and critique | `critic` | Validation and Critic |
| 8 Your review | `awaiting_approval`, `changes_requested` | none: a person decides |
| 9 Report | `report`, `completed` | none |

The mapping lives in `lib/workflow.ts`. It is the frontend's reading of the workflow until the API returns per-step statuses (handoff A4). Mock mode advances the stage on a timer (`lib/api/mock.ts`) and returns no agent outputs, and the Analysis screen says so.
