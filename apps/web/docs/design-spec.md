# NEXORA AI — Product Design System & Frontend Experience Specification

**Document:** `design.md`  
**Product:** Nexora AI  
**Design owner:** Zedan  
**Scope:** Frontend visual system, screen design, interaction design, motion, spatial/3D direction, and launch identity.  
**Status:** Master design specification for frontend implementation.  
**Design revision:** 2.0 — premium dark spatial direction with controlled neon indicators.  

---

## 1. Product definition

Nexora AI is a multi-agent investment-intelligence platform for people working toward a defined savings goal. A person supplies a goal and their current position; the platform gathers evidence, tests assumptions, evaluates possible plans, challenges the proposed result, and presents a decision for the person to review.

Nexora is **decision-support software**. It does not trade, place orders, connect to a brokerage for execution, or autonomously move a user's money. The user remains responsible for the final decision.

The product experience must make three things clear at every stage:

1. **What the system knows:** information supported by supplied data or traceable evidence.
2. **What the system assumes:** inputs, estimates, model outputs, and uncertainties that need to remain visibly distinguishable from facts.
3. **What the user is being asked to decide:** the proposed plan, its trade-offs, the validation state, and the evidence behind it.

The interface should feel like a precise decision instrument: composed, legible, calm, transparent, and trustworthy. It must not feel like a trading terminal, a speculative trading app, a gamified savings product, or a generic AI chat interface.

### 1.1 Product areas

The frontend comprises these six product areas:

1. **Setup** — enter and confirm the savings goal and planning assumptions.
2. **Dashboard** — understand the proposed plan, outcome and available options.
3. **Analysis progress** — follow the seven stages of the multi-agent analysis.
4. **Evidence** — inspect sources, dates, links, assumptions and the claims they support.
5. **Review** — inspect the validated recommendation and approve it or request changes.
6. **Report** — read the durable record of the plan, assumptions, analysis and evidence.

The exact backend orchestration order and API states remain governed by the technical specification and API responses. This document specifies how those states are presented, not how the engine calculates or orchestrates them.

---

## 2. Design thesis and principles

### 2.1 Art-direction thesis

**A premium spatial intelligence instrument: dark, precise, dimensional and quietly luminous.**

Nexora should feel like an expensive, purpose-built decision environment: the visual discipline of a private-bank research terminal, the tactile precision of an instrument panel, and the dimensional craft of a premium 3D product film. The experience is dark-first, with neon used as a controlled information signal—not as decoration.

The interface should feel engineered, not themed. Depth establishes hierarchy. Light indicates state. Motion explains causality. Evidence remains clearer and more authoritative than spectacle.

This direction rejects:

- Cheap cyberpunk styling, rainbow neon, saturated gradients across whole screens, and glowing text.
- Glassmorphism made from stacked blurred panels.
- Floating orbs, random particles, generic neural-network visuals and stock AI imagery.
- Every card floating or moving independently.
- 3D charts that distort or overstate financial information.
- Neon applied to financial figures, axis labels or ordinary body text.
- Continuous animation, idle breathing, spring bounce and excessive parallax.
- AI output that appears more certain because it glows.
- Any presentation that makes Nexora look like a trading terminal or suggests trade execution.

### 2.2 Five design principles

1. **Evidence before spectacle.** 3D and motion may frame a finding, but the claim and its evidence remain the centre of attention.
2. **Luminous signals have meaning.** Every neon colour maps to a defined interaction or status. No colour is used merely to make a screen look expensive.
3. **Facts and estimates have different visual authority.** Verified evidence, user inputs, model outputs and provisional interpretations must remain distinguishable.
4. **Motion explains a change.** Animate progress, relationships, focus and state transitions; never animate for activity alone.
5. **The user owns the decision.** The interface must never imply that Nexora has invested money or executed a transaction.

### 2.3 Experience character

The product should feel:

- High-end and meticulously finished, without luxury-brand clichés.
- Intelligent, technical and calm under pressure.
- Spatial, but always readable and controllable.
- Visually distinctive through material, lighting and motion craft—not excessive colour.
- Trustworthy: data is stable, evidence is reachable and uncertainty is visible.
- Responsive and composed on both large displays and phones.

### 2.4 The premium rule

A screen earns its premium character through precise alignment, excellent typography, disciplined contrast, realistic material response, intentional depth and flawless interaction states. It must not rely on expensive-looking effects to hide weak hierarchy or missing data.

## 3. Colour and surface system

Nexora uses a dark-first spatial environment. The base is deep obsidian/navy; content planes move through charcoal values. Thin edge light and carefully controlled emissive indicators separate active elements. Content surfaces are opaque and legible—never a stack of frosted-glass cards.

### 3.1 Core colour tokens

| Token | Value | Purpose |
|---|---|---|
| `canvas` | `#080B12` | Deep midnight/obsidian application background. |
| `surface-1` | `#0E131D` | Background plane and quiet structural regions. |
| `surface-2` | `#131B28` | Main content plane. |
| `surface-3` | `#1A2535` | Foreground or selected content plane. |
| `surface-inset` | `#0B1019` | Recessed areas and provisional information. |
| `ink-primary` | `#F1F4F8` | Main text and all primary financial figures. |
| `ink-secondary` | `#AAB5C5` | Supporting text, labels and metadata. |
| `ink-muted` | `#7D899B` | Non-essential metadata and inactive labels only. |
| `rule` | `#293547` | Structural hairlines inside a plane. |
| `rule-strong` | `#46546A` | Plane boundaries, table rules and stronger separators. |
| `neon-violet` | `#B9A2FF` | Active selection, focus, current plane and key interaction state. |
| `neon-cyan` | `#55E4F2` | Live agent activity, active data path and processing signal. |
| `neon-mint` | `#67E6B3` | Confirmed success and passed validation only. |
| `neon-amber` | `#F4C46D` | Caution, pending checks and provisional status where returned by the API. |
| `alert` | `#FF647C` | Verified negative variance, verified anomaly and critical failure only. |
| `focus-ring` | `#B9A2FF` | Keyboard focus and active-control outline. |

These values are the central tokens. Do not introduce one-off neon colours inside individual components.

### 3.2 Neon indicator system

Neon is a **state language**, not a decorative coating.

- **Violet:** selected plane, current focus, active navigation and the single primary interaction target.
- **Cyan:** live processing, active agent, data movement or an evidence relationship currently being traced.
- **Mint:** a backend-confirmed completed check, verified success or confirmed ready state. Never use mint to imply an investment return is good.
- **Amber:** pending, caution, incomplete evidence or provisional status, only when supported by the returned state.
- **Crimson:** verified negative variance, verified anomaly or critical error only.
- Financial figures remain off-white. No neon digits, gradient figures or glowing percentage values.

Glow treatment is restrained and local:

- Use a 1px luminous edge or short indicator stroke first.
- A soft halo may sit immediately outside an active indicator, with low opacity and a tight radius.
- Never apply a large glow behind a whole card, chart, paragraph or page.
- No more than one primary plane receives the violet active rim at a time.
- Cyan may trace a currently active path, but it must stop when the process is idle or complete.
- Glow must not be the sole state indicator; pair it with a label, icon or shape change.

### 3.3 Surface and material rules

- Use opaque charcoal content planes with visible value separation.
- A plane advances one surface value when it moves closer in the spatial hierarchy.
- Separate planes with a fine top rim, a clear Z gap and, only when necessary, a single restrained shadow beneath the foreground plane.
- No blur on data surfaces, tables, financial values or evidence content.
- A small backdrop blur may be used only for a transient navigation overlay if it exists in the approved screen design; never use it as the main surface system.
- Materials for 3D objects may include smoked graphite, matte ceramic, satin metal and dark anodised surfaces. Avoid glossy plastic and excessive chrome.
- The one atmospheric violet light field may appear behind the launch/hero 3D stage only. It must not sit behind tables, evidence text or financial figures.
- Avoid ornamental borders, repeated nested containers and large ambient shadows.

### 3.4 Contrast and semantic discipline

- All text and controls must meet WCAG 2.2 AA contrast requirements.
- Muted grey is not permitted for essential instructions or critical financial metadata if it fails contrast.
- Do not encode status by colour alone.
- Provisional AI output sits on a recessed, darker plane with a broken or dashed edge and explicit wording such as “Provisional” only when that state is supported by the API.
- Verified facts do not glow. Their authority comes from provenance, clarity and evidence.

## 4. Typography and numeric discipline

### 4.1 Typeface direction

Use a modern neo-grotesk sans serif for interface and narrative text, paired with a technical monospace for audit-oriented information.

Preferred implementation, subject to the fonts already available in the starter:

- **Interface / narrative:** Geist Sans.
- **Technical / numeric:** Geist Mono.

If these are not already available locally in the starter, use the closest existing neo-grotesk and monospace fonts already present. Do not add a font dependency or fetch remote fonts without approval. Keep font loading local and avoid layout shifts.

### 4.2 Type scale

Use the following desktop scale as the baseline. On phone widths, reduce display sizes by one step where necessary while preserving hierarchy.

| Role | Desktop size | Weight | Line height | Usage |
|---|---:|---:|---:|---|
| Display | 40px | 500 | 1.08 | One primary page statement or key goal amount. |
| H1 | 32px | 550 | 1.15 | Page title. |
| H2 | 24px | 550 | 1.2 | Major section heading. |
| H3 | 18px | 600 | 1.3 | Component or subsection heading. |
| Body large | 16px | 400 | 1.55 | Introductory explanations. |
| Body | 14px | 400 | 1.5 | Main interface copy. |
| Label | 12px | 550 | 1.35 | Form labels, table headers and metadata labels. |
| Micro | 11px | 500 | 1.35 | Compact metadata only; never essential instructions. |
| Numeric display | 32–40px | 500 | 1.1 | Key financial outcome. |
| Numeric body | 14px | 500 | 1.4 | Tables, comparisons and financial details. |

Do not use very light font weights for essential financial information. Maintain sufficient contrast and avoid long passages in all caps.

### 4.3 Numeric rules

- Use tabular numerals for all financial values.
- Align amounts on the right in tables and comparison columns.
- Keep precision consistent within a comparison group.
- Reserve a stable width for values that update asynchronously.
- Do not animate values by rapidly counting through intermediate financial amounts.
- Use the currency code `AED` at the scope level—such as a section heading, summary header or table column label—rather than repeating it on every row.
- Use a consistent grouping convention: `1,000,000`.
- Use a consistent decimal policy based on the API's precision and the meaning of the value. Do not invent precision or round a source figure differently from the documented display rules.
- Percentages must include `%`; durations must state months or years; dates must be unambiguous.
- Never display a financial number without an intelligible label and, where applicable, an evidence path.

---

## 5. Spatial grid, proportions and responsive behaviour

### 5.1 Desktop grid

- Reference viewport: `1440 × 900`.
- Maximum content width: `1360px`.
- Outer page margins: `40–64px`, scaling with viewport width.
- Main content grid: 12 columns.
- Column gap: `24px`.
- Standard content gap: `24px`.
- Compact internal gap: `8–12px`.
- Section separation: `40–56px`.
- Major narrative transition: `64–88px` where the content requires editorial pacing.

Use asymmetric composition where it makes the relationship between plan, evidence and decision clearer. Avoid forcing every screen into identical cards or a uniform grid.

### 5.2 App shell

The signed-in product uses a stable application shell:

- A compact left navigation rail on wide desktop screens.
- A restrained top header for current context and existing account-level actions.
- A main content canvas with a readable maximum width.
- A contextual evidence region attached to the information it explains.
- A spatial stage only on screens where it has an approved informational purpose; the stage must never obstruct core reading or interaction.

On smaller screens, navigation becomes a compact, keyboard-accessible control. The spatial stage must simplify or become a static/flat composition where viewport size or performance requires it.

### 5.3 Spatial depth map

Use consistent depth roles. These are design coordinates, not literal CSS values:

| Layer | Relative Z | Content | Motion rule |
|---|---:|---|---|
| Background context | `−80` to `−160` | Quiet rails, low-contrast context and non-essential environmental geometry. | May drift by at most 4–6px over 8 seconds, only in a hero/intro stage. |
| Midground | `0` | Main plan structure, agent path or option relationship. | Enters or changes on a meaningful state threshold only. |
| Foreground | `+32` to `+40` | Active metric label, selected claim, decision or evidence target. | Locked while the user reads or acts. |
| Inspection plane | `0`, camera head-on | Tables, source text, IDs, dates, values and report content. | No perspective, drift or parallax. |

Camera perspective is restrained: maximum 4° of scene tilt in a spatial hero, and exactly 0° for financial inspection. Never tilt axes, values, table rows or evidence text.

### 5.4 Breakpoints

| Name | Width | Behaviour |
|---|---:|---|
| Wide desktop | `1440px+` | Full navigation rail; spatial stage and asymmetric content when useful. |
| Desktop | `1200–1439px` | Full rail; narrower stage and content columns. |
| Tablet | `768–1199px` | Compact navigation; reduce 3D depth and move supporting regions below related content. |
| Mobile | `390–767px` | Single-column reading; spatial scenes become simplified and never control task completion. |
| Small mobile | `320–389px` | Flat, legible composition; preserve all information and actions without horizontal overflow. |

### 5.5 Mobile and low-capability fallback

- Keep all decision-critical information in a flat, readable layout.
- Replace complex 3D scenes with a static key frame or a simplified 2D representation.
- Do not hide evidence behind a spatial interaction or hover state.
- Maintain stable amount alignment and readable line lengths.
- Keep primary controls reachable with a thumb and keyboard.
- Respect `prefers-reduced-motion` and device performance; do not force 3D on a device that cannot render it smoothly.

## 6. Shared application shell and component system

### 6.1 Navigation rail

Purpose: keep the six product areas discoverable while reinforcing the dark spatial instrument identity.

Anatomy:

- Nexora wordmark.
- Six product destinations: Setup, Dashboard, Analysis, Evidence, Review and Report.
- A thin violet active marker and a clear text label for the current destination.
- Optional existing account/profile control at the bottom.

Behaviour:

- Active navigation may use a subtle violet edge light; the label itself remains off-white.
- Inactive items remain readable and do not glow.
- Keyboard focus receives a clearly visible violet focus ring.
- On mobile, use a compact accessible navigation pattern.
- Do not expose unavailable product states as if they are ready.

### 6.2 Page header

Anatomy:

- Breadcrumb or workflow context where useful.
- Page title.
- One-sentence purpose statement where needed.
- Contextual actions only when supported by the current screen and product state.

Keep the header quiet. Do not turn it into a promotional hero on signed-in product screens.

### 6.3 Evidence reference

Anatomy:

- Claim or metric being supported.
- Source name.
- Publication or observation date supplied by the API.
- Clickable source link.
- Confidence or verification status where available in the API.

Behaviour:

- Every displayed financial figure must have a reachable evidence reference from its own screen.
- A user should not have to leave the current workflow and search manually for evidence.
- Missing evidence must be represented honestly; never fabricate a source, date or URL.
- Source links open safely and have accessible names that make the destination clear.

### 6.4 Confidence and data provenance

Use four conceptual provenance classes, mapped to the actual backend data fields:

1. **User-provided input** — entered or confirmed by the user.
2. **External evidence** — supported by a source and date.
3. **Model output** — generated by the quant or agent system.
4. **Provisional interpretation** — uncertain, incomplete or awaiting validation.

Use the semantic indicator system consistently: cyan for active processing, mint for a backend-confirmed completed check, amber for a supported provisional/pending state, and crimson only for verified negative variance or anomalies. Do not infer confidence from colour or invent a backend confidence taxonomy. If the API provides a confidence score or status, present it according to its actual meaning and thresholds.

Provisional claims are recessed one plane, lower contrast than verified facts, and visibly labelled. They must never glow more strongly than the evidence supporting them.

### 6.5 Financial summary figure

Anatomy:

- Clear metric label.
- Primary value in stable off-white tabular numerals.
- Unit or currency context.
- Comparison period or assumption context where relevant.
- Evidence affordance.
- Provenance or stale-data marker where relevant.

A financial figure is never neon, animated by counting, placed over a luminous field or tilted in 3D. Neon may identify the active container edge or selected metric context, never the amount itself.

### 6.6 Option comparison block

Use a disciplined comparison structure to show a baseline and alternative plans.

Each option must make these things clear when supplied:

- Option name.
- Contribution or savings assumption.
- Expected outcome.
- Relevant horizon.
- Risk or uncertainty measure.
- Main trade-off.
- Supporting evidence.

A selected option may receive a fine violet rim. Avoid glowing figures, 3D-perspective comparison axes or visual treatments that make one option appear better without evidence. Do not label an option “best” unless the product and backend explicitly supply that decision and its rationale.

### 6.7 Validation checklist

Show validation as explicit conditions, not unexplained green ticks.

Each item includes:

- Validation statement.
- Current status from the API.
- Explanation or failure reason where provided.
- Evidence or detail link where relevant.

A confirmed pass may use a restrained mint indicator. A pending or provisional state may use amber. A failed or critical state uses crimson only when the API reports that meaning. A completed status must not be inferred from the absence of an error.

### 6.8 Action block

For consequential actions, present:

- What the user is being asked to do.
- The resulting state change in plain language.
- Validation readiness.
- The action control.
- A route to inspect evidence and assumptions first.

A primary action may have a restrained violet edge or focus treatment. Do not make the button pulse or glow continuously. Approve and Request changes must be disabled unless the API confirms that the run is at human review and validation has passed. A disabled action must expose a concise explanation of what is still required.

## 7. Screen specifications

## 7.1 Setup — define the goal

### Purpose

Collect the user's savings goal and the assumptions needed for the analysis. Make it obvious which values are supplied by the user and which values are suggested defaults.

### Layout

- Use a focused, single-purpose form canvas rather than a dashboard-like collection of panels.
- Start with the goal amount as the primary input.
- Group the remaining inputs into clearly labelled planning sections.
- Keep a concise summary of the entered scenario visible on desktop; on mobile, place it after the form or make it collapsible without hiding essential values.
- Provide a clear progression from input to review/analysis initiation.

### Input fields

The initial mock scenario uses these known values:

| Field | Base mock value | Presentation |
|---|---:|---|
| Savings goal | AED 1,000,000 | Primary goal amount input. |
| Time horizon | 20 years | Duration input. |
| Current savings | AED 50,000 | Existing balance input. |
| Monthly contribution | AED 2,500 | Recurring contribution input. |
| Expected return assumption | 8% | Percentage input, visibly identified as an assumption. |
| Inflation assumption | 3% | Percentage input, visibly identified as an assumption. |
| Volatility assumption | 15% | Percentage input, visibly identified as an assumption. |

These are the supplied base-case values, not a claim that every input must be editable in every future API version. Match the actual API contract and product permissions. Do not add extra financial inputs without product requirements.

### Interaction rules

- Validate input shape and required fields only; do not calculate financial results in the browser.
- Keep user-entered values intact when validation fails.
- Label assumptions explicitly.
- If an assumption is supplied by the platform, distinguish it from a user-entered value.
- Do not imply the goal is achievable before the analysis has returned its result.
- Submit only through the documented API contract or mock adapter.
- Show loading, validation error, request error and stale-data states.

### Completion state

After a successful submission, show the next workflow state returned by the API. Do not assume that a run has started or completed unless the API confirms it.

---

## 7.2 Dashboard — understand the plan

### Purpose

Give the user a fast, trustworthy understanding of the current plan, its projected outcome, its options and its uncertainties.

### Information hierarchy

1. Current goal and time horizon.
2. Primary outcome relative to the goal.
3. Nominal outcome and today's-money outcome, when returned.
4. Probability or confidence result, with the exact API meaning and evidence.
5. Required contribution or gap information, when returned.
6. Available plan options and their trade-offs.
7. Assumptions, provenance and freshness.

Do not build a KPI wall. Keep the first viewport focused on the goal and the few figures that explain the current plan. Additional assumptions and option detail should be available below the fold.

### Base mock scenario

The supplied mock response must be displayed exactly as received:

- Goal: AED 1,000,000.
- Horizon: 20 years.
- Current savings: AED 50,000.
- Monthly contribution: AED 2,500.
- Expected return assumption: 8%.
- Inflation assumption: 3%.
- Volatility assumption: 15%.
- Nominal outcome: AED 1,718,891.
- Today's-money outcome: AED 951,708.
- Estimated probability of reaching the goal: approximately 36%.
- Required monthly contribution: AED 2,648.

These figures are mock data only. The frontend must never calculate, interpolate or recreate them.

### Visualisation rules

- Financial charts remain flat, legible and accurately scaled. Do not render chart axes, labels or bars on tilted 3D planes.
- A 3D spatial object may be used as a contextual representation of the plan's structure, horizon or connected analysis only when the API supplies the relationships being visualised.
- Use the spatial stage as a separate context layer, never as a substitute for a data chart or a numeric summary.
- Neon cyan may trace an active data relationship; violet may identify the selected state. These effects must stop when the interaction or process stops.
- Do not use neon chart fills, luminous number labels, pulsing probability values or decorative particles.
- If a projected range or probability distribution is provided, show its uncertainty honestly; do not reduce a distribution to a falsely precise single line.
- Charts must have a clear title, axis labels, units, legend where needed and an accessible text/table equivalent.
- Never imply that a projected path is a guaranteed result.

### Option comparison

Present options as neutral alternatives. Make trade-offs visible and comparable. Do not use persuasive “recommended” styling unless the backend explicitly identifies an option as recommended and supplies the basis for that designation.

### Evidence

Each key outcome and assumption must expose its evidence path directly from the metric or its supporting detail. Preserve provenance and stale-data state.

---

## 7.3 Analysis progress — follow the seven stages

### Purpose

Show that analysis is progressing, what has been completed, what is currently running, and what remains. The experience should make the multi-agent process understandable without exposing internal implementation noise.

### Seven-stage presentation model

Use the following human-readable stage model as the presentation baseline. The actual identifiers, order, running state and completion state must map to the orchestration API. If the backend's canonical seven steps differ, use the backend's canonical names and ordering rather than rewriting its workflow in the UI.

1. **Goal interpretation** — establish the goal, horizon and starting assumptions.
2. **Evidence gathering** — retrieve relevant data and supporting sources.
3. **Assumption assessment** — review the assumptions used by the plan.
4. **Plan construction** — evaluate the plan or candidate options supplied by the engine.
5. **Quantitative testing** — present the quantitative engine's returned tests and results.
6. **Risk and portfolio review** — present the risk and portfolio agents' returned assessment.
7. **Independent critique** — present the critic's review and whether the run is ready for human review.

These labels describe the user-facing narrative, not new backend agent responsibilities. Do not imply that an agent ran or passed a check without API evidence.

### Layout and behaviour

- Present the seven steps as a clear sequence that works as ordinary text and a navigable progress structure.
- A subtle spatial rail may connect the stages when the screen design calls for it. The rail is structural, not decorative.
- The currently running step may be indicated by one restrained cyan active trace and a text status. Completed backend-confirmed steps use a stable mint marker; pending steps remain neutral; failed steps use the API's actual failure status.
- Do not animate all seven steps at once or show fake progress percentages.
- Selecting a step may reveal its returned detail, output and evidence without hiding the rest of the sequence.
- The entire seven-step journey must remain understandable when all animation and 3D are disabled.

### Motion

Use a restrained sequential focus transition when the active stage changes. Completed stages should settle and remain still. Do not make seven independent animations run simultaneously.

---

## 7.4 Evidence — inspect the basis

### Purpose

Let a user verify the evidence supporting a claim, number, assumption or agent conclusion.

### Layout

- Start with the claim or metric that led the user to this evidence view.
- Show the supporting sources in a structured, scannable list.
- Keep source identity, date, relevance and link visible without requiring the user to open each item.
- Provide a clear distinction between source evidence, user inputs, model outputs and provisional interpretations.
- Provide filters only for categories and attributes actually returned by the API.

### Evidence item anatomy

Each item should include, where available:

- Source or publisher.
- Title or claim.
- Publication/observation date.
- Source link.
- Related metric or claim.
- Agent or analysis stage that used it, if supplied.
- Confidence or verification state, if supplied.
- A concise source summary, only if returned or generated by the documented system.

### Interaction

- Selecting an evidence item opens its detail in context without losing the originating claim.
- Source links must be keyboard reachable and clearly named.
- Evidence must remain accessible from the dashboard, review and report wherever the same figure or claim appears.
- Do not fabricate summaries, publication dates, relevance scores or source metadata.

---

## 7.5 Review — user decision point

### Purpose

Present the completed analysis for a human decision. This is the most consequential screen in the product and must be calm, explicit and unambiguous.

### Layout

Organise the review in this order:

1. Goal and plan being reviewed.
2. Key outcome figures and their evidence links.
3. Assumptions and uncertainty.
4. Important risks and limitations returned by the system.
5. Validation checklist and current validation result.
6. User decision actions.

Do not hide limitations below the approval action. Do not use urgency, scarcity or persuasive language.

### Decision actions

The two product actions are:

- **Approve**
- **Request changes**

Rules:

- Both actions are disabled until the run has reached the API's human-review state and validation has passed.
- The frontend reads the run state and validation result from the API; it must not calculate readiness itself.
- The backend remains responsible for enforcing validation and approval rules.
- A click must be followed by a real API request. Never show a successful decision before the backend confirms it.
- For Request changes, capture the reason only if the API contract supports the required input.
- After an action, show the exact state returned by the API.
- Prevent accidental repeat submissions while a request is in progress.
- If the API rejects the action, preserve the user's context and explain the returned reason.

### Decision language

Use factual language. Avoid “unlock”, “secure your future”, “guaranteed”, “perfect plan” or other promotional expressions. The user is reviewing decision support, not accepting a promise.

---

## 7.6 Report — durable decision record

### Purpose

Provide a readable record of the goal, plan, assumptions, analysis result, risks, validation and evidence that informed the user's decision.

### Structure

1. Report title and generated timestamp, if supplied.
2. Goal summary.
3. Plan summary and option selected or reviewed, if applicable.
4. Key outcome figures.
5. Assumptions and scenario inputs.
6. Risk and uncertainty findings.
7. Evidence and source references.
8. Review outcome and validation state.
9. Limitations and mandatory disclaimer.

### Reading and export behaviour

- Use a clear document-like reading width.
- Preserve the same numeric formatting and evidence links as the dashboard and review screens.
- Use print-friendly styles if browser printing is supported by the product implementation.
- Add PDF download or sharing only when a real supported implementation exists and its data handling is approved.
- Do not present an ungenerated or incomplete report as final.
- Do not invent a timestamp, approval status, selected option or evidence record.

---

## 8. Motion and spatial interaction system

Motion is a functional layer of the product. The physical reference is a weighted precision assembly: components travel along constrained paths, decelerate cleanly and settle with a crisp detent. Spatial depth and neon indicators must make state, relationship and causality easier to understand.

### 8.1 Motion principles

- One expressive job per moment.
- A single active focal plane receives emphasis; surrounding context may recede but must remain readable.
- No idle breathing or infinite loops in the signed-in dashboard.
- No spring bounce or elastic overshoot for financial information.
- No counting animation for financial values.
- No scroll-jacking or forced camera movement.
- No motion that makes a source, label, control or figure harder to inspect.
- Cancel in-flight choreography when the user interacts, navigates or changes the target.
- Avoid entrance animations on every section.
- 3D transitions must have a flat/static fallback and must not gate task completion.

### 8.2 Timing and easing tokens

| Token | Duration | Easing | Use |
|---|---:|---|---|
| `motion-instant` | 100ms | `cubic-bezier(0.2, 0, 0, 1)` | Focus and tiny state changes. |
| `motion-fast` | 160ms | `cubic-bezier(0.2, 0, 0, 1)` | Hover, pressed and indicator changes. |
| `motion-standard` | 240ms | `cubic-bezier(0.22, 1, 0.36, 1)` | Disclosure, selection and compact panel transitions. |
| `motion-emphasis` | 360ms | `cubic-bezier(0.22, 1, 0.36, 1)` | Major content change or active-stage focus. |
| `motion-spatial` | 520ms | `cubic-bezier(0.16, 1, 0.3, 1)` | A single major 3D plane arrival or hero transition. |

Nothing in the signed-in interface should require more than 520ms to settle. The launch ident is the exception because it is a self-contained media asset of 5–10 seconds.

### 8.3 Spatial and 3D implementation rules

- Use the installed Spatial and 3D skills to plan geometry, depth, material response, camera and optimisation.
- Build a coherent Nexora spatial language from machined planes, rails, layered data paths, precision apertures and restrained emissive edges.
- Avoid random floating objects, particle storms, generic spheres, decorative holograms and excessive chrome.
- Limit environmental parallax to 4–6px and only in a non-interactive hero stage.
- Keep camera tilt at or below 4° for spatial context; switch to 0° for every table, chart, report and evidence inspection state.
- Financial figures and chart axes are always head-on and stable.
- Use localised violet/cyan emissive accents only where their semantic state applies.
- Provide static poster, 2D fallback and a no-WebGL path if the chosen implementation depends on WebGL.
- Do not add a 3D, animation or rendering library without Zedan's explicit approval.

### 8.4 Motion sheet by screen

| Area | Trigger | Visual intent | Motion | Cancel / reduced-motion behaviour |
|---|---|---|---|---|
| Setup | Form ready | Establish the input stage | One quiet plane arrival, up to 240ms; no floating labels | Render in final state; preserve focus and field hierarchy. |
| Setup | Validation result | Connect issue to relevant input | Field edge changes over 160ms; no shake | Show the message and focus target immediately. |
| Dashboard | Data becomes available | Establish the plan's current state | One spatial-stage reveal, up to 360ms; values appear resolved | Show final values and static stage immediately. |
| Dashboard | User changes option | Clarify the selected alternative | Midground plane swaps on a constrained rail, 200–360ms; active violet rim follows once | Instant selection with text/outline state. |
| Analysis | Active stage changes | Show progress and agent handoff | Cyan trace moves to the active stage, up to 360ms; completed nodes remain static | Update active state without movement. |
| Evidence | Claim/source relationship opens | Make provenance traceable | A single cyan line or edge highlights the relationship, up to 240ms | Show direct link and source labels without motion. |
| Review | Validation state changes | Make readiness unmistakable | One crisp semantic indicator transition, 160–240ms | Text and icon state change immediately. |
| Review | Approve / Request changes submitted | Communicate a real pending request | Button enters a stable pending state; no celebratory animation | Display exact API-confirmed state. |
| Report | Report opens | Move into inspection posture | Perspective resolves to 0° and all ambient motion stops, up to 360ms | Render flat and static. |

### 8.5 Scroll choreography

Use native scrolling. A chapter transition may change the active spatial plane or trace a relevant evidence relationship, but it must not hijack scroll, pin the user in a forced sequence or make content appear only while scrolling. Every scroll state must have a stable non-animated equivalent.

### 8.6 Neon indicator animation

- A live processing indicator may use a single short travel/trace animation while the API reports the process as active.
- A completed state becomes static; it does not continue pulsing.
- A selected control may receive a short edge-light transition on selection, not an infinite glow.
- An anomaly indicator remains static crimson after it is identified; do not make errors flash.
- Never use rapid flashing, strobing or high-frequency brightness oscillation.

### 8.7 Reduced motion

When `prefers-reduced-motion: reduce` is active:

- Remove non-essential transforms, parallax, camera moves and scroll choreography.
- Replace animated entrances with immediate rendering.
- Keep neon semantic colour as a static edge/marker where it supports state recognition.
- Keep source links, validation, status and evidence relationships intact.
- Do not autoplay the launch ident.
- Offer a static poster and direct access to the application.
- Avoid flashing, rapid scale changes or simulated depth movement.

## 9. Nexora cinematic launch identity

### 9.1 Creative concept: “Seven signals. One clear decision.”

Create an original 7–8 second cinematic ident. The visual metaphor is a premium spatial instrument assembling seven separate signals into one coherent intelligence structure. Each signal represents a stage in Nexora's multi-agent analysis, without pretending to visualise actual live agents or financial data during the brand film.

The stage is deep obsidian with layered graphite planes and a restrained atmospheric violet light source. Seven precision-machined rails/planes enter from distinct directions. A controlled cyan light trace travels along their edges; the planes register into a coherent geometric structure. A crisp lavender rim marks the final aligned plane, and the NEXORA AI wordmark resolves in off-white.

The result should feel like an original premium technology identity—not a Netflix imitation, game intro, cyberpunk trailer or generic AI animation. Do not copy another company's logo, typography, sound or animation sequence.

If an approved Nexora logo or monogram is supplied, use it. If not, use the NEXORA AI wordmark only; do not invent a definitive logo without approval.

### 9.2 Storyboard and timing

| Time | Scene | Action and intention |
|---|---|---|
| 0.0–0.8s | Signal | Deep obsidian stage appears. A single fine cyan line activates with a restrained original sonic tick. |
| 0.8–2.6s | Seven paths | Seven machined rails/planes emerge from darkness in a measured sequence. Each receives a small edge signal; no particle clouds or orbs. |
| 2.6–4.8s | Registration | Rails align along a common axis. A cyan trace moves through the connected geometry, showing convergence without implying a live financial calculation. |
| 4.8–6.2s | Precision lock | The structure settles with one controlled mechanical detent. The active edge changes from cyan to lavender. |
| 6.2–7.8s | Brand resolve | NEXORA AI appears in off-white. Hold the final frame long enough to read while the sound resolves and decays. |

Total target duration: **7.8 seconds**, within the required 5–10 second range. The sequence must remain comprehensible when played silently.

### 9.3 3D art direction

- Use precision-machined geometry: thin planes, bevelled rails, apertures, aligned layers and controlled negative space.
- Materials: smoked graphite, matte ceramic, satin titanium and dark anodised metal.
- Lighting: one restrained violet atmospheric field behind the object, cyan edge traces during convergence, and a single lavender final rim.
- Neon is emissive only on the active edge or signal path; do not emit light from the wordmark or financial figures.
- Avoid chrome excess, glossy plastic, star fields, particle clouds, floating spheres, generic neural-network diagrams and dramatic lens flares.
- Use a controlled camera with restrained perspective; geometry movement carries the reveal.
- The final static frame must be legible at small sizes and work as a poster/fallback.
- Optimise geometry, texture sizes, frame rate and export format for web delivery.

### 9.4 Original sound direction

Create an original Nexora sound identity specifically for this sequence:

1. A precise low mechanical register as the first signal activates.
2. Seven delicate tonal/mechanical ticks that suggest independent paths registering, without sounding like a countdown alarm.
3. A controlled harmonic rise as the rails align.
4. A short, warm sub-bass/mechanical detent and restrained tonal resolve on the NEXORA AI reveal.

No borrowed sonic logo, recognisable melody, stock cinematic boom or copyrighted samples. Keep the mix premium and restrained, with no sudden peak that startles the user. Export a clean master and a web playback audio track.

### 9.5 Playback and replay

- Play the ident on the user's first eligible launch only, subject to browser autoplay restrictions.
- Autoplay must start muted unless the user has explicitly enabled sound through a user gesture.
- Provide Skip / Continue access so the user is never blocked.
- Provide a visible **Replay introduction** action from the product's brand/about area or account menu.
- Provide a sound toggle during playback and on replay.
- Replay must restart the full video and audio from time zero.
- Do not replay automatically on every route change or every dashboard visit.
- Do not add persistent tracking or browser storage for replay completion without an approved privacy-safe implementation. If persistence is required, use the project's approved mechanism and do not store financial data in it.
- Respect `prefers-reduced-motion`: show the poster and an optional user-initiated playback control instead of autoplay.
- Provide captions or a text description of the ident's meaning if sound or motion is unavailable.

### 9.6 Deliverable quality

The deliverable is an actual playable video file with original audio—not merely an HTML animation described as a video. Use a browser-compatible format and provide a poster fallback. Optimise file size, first-frame display and playback startup. Do not add a video or 3D library without approval; use the tools and capabilities already available in the environment.

---

## 10. Data states, freshness and feedback

Every screen must provide deliberate states for:

### Loading

- Preserve the page structure where possible.
- Use restrained skeletons only for content that is genuinely pending.
- Do not use fake percentage progress or fictional agent activity.
- Keep the page title and stable navigation available.

### Empty

- Explain what is absent and why, if known.
- Offer only the next action supported by the product flow.
- Never populate an empty state with invented figures or evidence.

### Error

- State what failed in plain language.
- Preserve user-entered data where safe.
- Offer a retry only where retry is supported.
- Keep backend detail and sensitive payloads out of the visible message.
- Do not display a successful state before the API confirms it.

### Stale data

- Mark stale information explicitly using the freshness status returned by the API.
- Keep the date/time context visible.
- Do not relabel old data as current.
- Do not invent a freshness threshold on the frontend if the API contract defines it.

### Success / completion

- Confirm only the state actually returned by the API.
- Distinguish “analysis complete”, “ready for review”, “approved” and “report generated” if those states exist; they are not interchangeable.

---

## 11. Accessibility and inclusive interaction

Target WCAG 2.2 AA as the implementation standard.

- All workflows must be completable by keyboard.
- Use semantic HTML and correctly associated labels.
- Maintain a visible focus indicator with adequate contrast.
- Preserve logical focus order when panels, dialogs or evidence details open.
- Return focus to the originating control when a temporary layer closes.
- Provide accessible names for icon-only controls.
- Do not encode state using colour alone.
- Maintain readable contrast for text, controls and non-text indicators.
- Ensure form errors are associated with their fields and announced to assistive technology.
- Provide text or table equivalents for chart information.
- Respect reduced-motion settings.
- Do not use hover as the only way to expose evidence or critical information.
- Ensure touch targets are practical on phone-sized devices.
- Keep the disclaimer and evidence routes accessible at every viewport.

---

## 12. Content and terminology rules

Use precise, plain financial language. No hype, trading slang or unsupported certainty.

Preferred terms:

- Savings goal.
- Plan.
- Scenario.
- Assumption.
- Estimated outcome.
- Today's-money value.
- Probability of reaching the goal (only when that is the API's actual measure).
- Evidence.
- Source.
- Validation.
- Risk.
- Review.
- Approve.
- Request changes.

Avoid:

- Guaranteed return.
- Risk-free.
- Sure profit.
- Perfect portfolio.
- Beat the market.
- Auto-invest.
- Execute now.
- AI knows best.

Do not describe an estimate as a promise or a recommendation as a completed action.

The exact mandatory disclaimer on **every page** is:

> Decision support only. Not regulated financial advice.

Do not paraphrase, shorten or omit it.

---

## 13. Data, financial and interaction integrity

This design specification never authorises the frontend to calculate financial values.

- Financial figures must come from the API or the designated local mock response.
- The frontend must not calculate returns, compounding, inflation adjustments, probability, volatility, required contributions, portfolio weights or risk metrics.
- The supplied base-case values are static mock outputs, not frontend formulas.
- API response types, endpoints, enums and state transitions must come from `docs/Nexora_AI_Tech_Stack.md` and `docs/api-examples.md`.
- If the UI needs a missing backend field, record it for Advait as a `[for A]` requirement. Do not edit the API.
- Approval and Request changes must remain unavailable until the API indicates human review and successful validation.
- The backend must enforce consequential actions; hiding or disabling a button is not a security boundary.
- No frontend secret, private key, service credential or privileged token is permitted.
- No external data source may be called directly by the browser unless separately specified and approved.

---

## 14. Performance and implementation guidance

The visual quality must not come at the expense of usability or responsiveness.

- Prefer the existing Next.js App Router and existing project conventions.
- Use server components by default; use client components only when interaction or browser APIs require them.
- Keep client-side JavaScript lean.
- Lazy-load non-critical 3D and video assets.
- Reserve media dimensions to avoid layout shifts.
- Provide a poster and static fallback for video/3D content.
- Avoid expensive scroll listeners and unnecessary layout reads.
- Use transform/opacity for motion where practical; do not animate layout-heavy properties without a reason.
- Cancel or clean up observers, event listeners and animation instances.
- Keep chart and number transitions stable.
- Do not add dependencies without Zedan's explicit approval.
- Do not introduce another test framework; use the existing Playwright MCP workflow.

---

## 15. Design quality-control checklist

Reject an implementation if any of these defects appear:

1. **Cheap neon overload:** multiple competing glows, rainbow accents, neon text or saturated borders around every panel.
2. **Decorative 3D:** floating orbs, random particles, generic holograms or spatial effects unrelated to the user's task.
3. **False certainty:** assumptions, estimates or provisional AI output presented like verified facts.
4. **Numeric instability:** shifting, jittering, inconsistent precision or animated financial figures that are difficult to verify.
5. **Weak alignment:** inconsistent baselines, ragged amount columns or arbitrary spacing.
6. **Container overload:** cards inside cards, excessive blur or too many competing surface treatments.
7. **Decorative motion:** idle movement, stacked transitions, bounce or scroll effects with no informational purpose.
8. **Broken evidence chain:** financial figures without a reachable source, date and link.
9. **Unusable inspection:** inaccessible keyboard flow, missing reduced-motion behaviour, cramped mobile screens or evidence that disappears on small screens.
10. **Fake intelligence:** invented agent activity, fabricated progress, made-up confidence values or placeholder results shown as real.
11. **Premature action:** approval or change requests available before human review and validation have passed.
12. **Identity mismatch:** copied brand animation, generic AI imagery or a 3D treatment that does not reinforce Nexora's precise, evidence-led identity.

## 16. Design acceptance criteria

A screen is design-ready only when:

- Its purpose and primary user task are immediately understandable.
- Its information hierarchy follows the product's decision flow.
- The dark surface hierarchy and semantic neon indicators are used consistently.
- Neon is limited to active states, focus, processing and confirmed semantic status; financial figures remain stable off-white.
- 3D has a specific informational or brand purpose and never replaces clear 2D financial inspection.
- Financial figures are stable, correctly labelled and API-sourced.
- The evidence behind each financial figure is reachable from that screen.
- Facts, assumptions, model outputs and provisional interpretations are distinguishable.
- Loading, empty, error and stale-data states have been designed.
- Keyboard and phone-width use are supported.
- Reduced-motion behaviour preserves the full task.
- Motion has a clear informational purpose and can be cancelled or removed.
- The exact disclaimer appears.
- The screen does not imply that Nexora executes trades.

The launch ident is accepted only when it is an original, playable 5–10 second video with original sound, replay and sound controls, autoplay-policy compliance, an accessible skip/continue path, a static fallback and reduced-motion support.

## 17. Final design authority

This document is the master visual and interaction specification for Nexora AI frontend work. It replaces the earlier cash-flow/anomaly-specific reference material; no cash-flow ledger or anomaly-dashboard chapters are part of the Nexora product specification.

Zedan owns the frontend design and may revise this document as the product evolves. Implementers must follow this specification and the technical API documentation together. Where a visual requirement conflicts with an API limitation, document the missing requirement for the API owner rather than changing backend files or fabricating data.

The standard is simple: Nexora should look and behave like a premium, dark spatial financial intelligence instrument—distinctive through precision 3D, controlled neon signals and deliberate motion, while remaining evidence-led, accessible, technically precise and always under the user's control.
