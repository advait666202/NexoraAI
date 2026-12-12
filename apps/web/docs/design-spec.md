# NEXORA AI — Product Design System & Frontend Experience Specification

**Document:** `design.md`  
**Product:** Nexora AI  
**Design owner:** Zedan  
**Scope:** Frontend visual system, screen design, interaction design, motion, spatial/3D direction, and launch identity.  
**Status:** Master design specification for frontend implementation.  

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

**Institutional calm, not fintech theater. Precision without spectacle.**

The visual language combines the discipline of Swiss financial print with the tactility of a precision instrument. It should communicate intelligence through alignment, hierarchy, evidence and deliberate pacing—not through decorative effects.

The experience rejects:

- Neon, cyberpunk and gaming aesthetics.
- Glassmorphism, floating orbs and gradient meshes.
- Decorative cards nested inside other cards.
- Glowing charts, oversized KPI walls and dashboard confetti.
- AI mascots, robot imagery and generic circuit-board illustrations.
- Unsubstantiated claims such as “guaranteed”, “optimal” or “risk-free”.
- Motion that exists only to make the product look busy.

### 2.2 Five design principles

1. **Evidence before persuasion.** Show why a conclusion exists before asking the user to trust it.
2. **Facts and estimates have different visual authority.** Reconciled inputs, external evidence, model outputs and provisional interpretations must not look identical.
3. **Numbers are instruments, not decoration.** Financial figures stay aligned, stable, correctly labelled and easy to compare.
4. **Motion explains a change.** Animate only when it clarifies progress, causality, focus or a state transition.
5. **The user owns the decision.** The interface must never imply that Nexora has invested money or executed a transaction.

### 2.3 Experience character

The product should feel:

- Analytical, not cold.
- Premium, not luxurious for its own sake.
- Human-controlled, not autonomous.
- Quietly technical, not futuristic theatre.
- Helpful, not persuasive.
- Detailed when evidence is inspected and restrained when the user needs orientation.

---

## 3. Colour and surface system

Use a light-first, warm-neutral palette. Separate content through value, spacing, alignment and fine rules. Shadows are not a primary hierarchy tool.

### 3.1 Core colour tokens

| Token | Value | Purpose |
|---|---|---|
| `canvas` | `#F5F4EF` | Main warm paper background. |
| `surface` | `#FFFFFF` | Primary reading and input surface. |
| `surface-subtle` | `#EFEEE8` | Quiet inset areas and grouped metadata. |
| `surface-raised` | `#FAF9F5` | Secondary surface where separation is needed without a shadow. |
| `ink-primary` | `#17211F` | Primary text, key values and high-emphasis controls. |
| `ink-secondary` | `#58635F` | Supporting text and descriptive labels. |
| `ink-muted` | `#7D8782` | Timestamps, secondary metadata and inactive labels. |
| `rule` | `#D8DCD5` | Structural hairlines, separators and table rules. |
| `rule-strong` | `#B9C1B8` | Stronger boundaries and selected outlines. |
| `accent` | `#285C50` | Primary focus, selected state and commitment actions. |
| `accent-soft` | `#E7EFEB` | Quiet accent background and selected-state support. |
| `alert` | `#A9473D` | Negative variance and verified anomalies only. |
| `alert-soft` | `#F5EAE7` | Background for the same verified negative states. |
| `focus-ring` | `#285C50` | Keyboard focus outline. |

These are the default Nexora design tokens. Keep them centralised; do not introduce one-off colour values in individual components without a system-level reason.

### 3.2 Semantic colour rules

- The accent is reserved for focus, active navigation, selected options, primary actions and positive commitment states.
- The alert colour is reserved for verified negative variance, verified anomalies, failed validation and critical errors. Never use it as a decorative contrast colour.
- Low-confidence or provisional AI output is **not automatically an alert**. Communicate provisional status using an explicit label, neutral surface, dashed or fine rule, and restrained metadata. Do not imply danger where the system only indicates uncertainty.
- Loading states use neutral surfaces and rules, not pulsing accent glows.
- Disabled controls use reduced contrast while remaining legible; do not rely on opacity alone to communicate disabled state.
- Do not encode meaning through colour alone. Pair every semantic state with text, iconography where available, or another non-colour indicator.

### 3.3 Surface and border rules

- Prefer a clean canvas with content arranged by alignment and whitespace.
- Use `1px` rules for most divisions.
- Use a stronger rule for active or selected boundaries.
- Reserve rounded corners for controls and bounded media, not every content group.
- Avoid large shadows. If a floating layer is required for a popover or dialog, use a very restrained shadow only to separate it from the page.
- Avoid stacking multiple bordered containers around the same content.

---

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
- Chapter or major narrative transition: `64–88px` where the content requires editorial pacing.

Use asymmetric composition when it improves the relationship between the main decision content and its supporting evidence. Do not force a symmetrical card grid across every screen.

### 5.2 App shell

The signed-in product uses a stable application shell:

- A compact left-side navigation rail on wide desktop screens.
- A restrained top header for current context, page identity and account-level actions that already exist in the product.
- A main content canvas with a readable maximum width.
- A contextual evidence region attached to the content it explains, rather than an unrelated generic sidebar.

Navigation must provide direct access to the six product areas. Current location must be obvious without relying only on colour. Do not create new product areas merely to fill navigation.

On smaller screens, the navigation rail becomes a compact, keyboard-accessible navigation control. It must not obscure the active content or force horizontal scrolling.

### 5.3 Breakpoints

Use these design breakpoints as starting points; validate the actual layouts at intermediate widths too:

| Name | Width | Behaviour |
|---|---:|---|
| Wide desktop | `1440px+` | Full navigation rail and asymmetric content layout. |
| Desktop | `1200–1439px` | Full navigation rail; narrower content columns. |
| Tablet | `768–1199px` | Compact navigation; supporting panels may move below their related content. |
| Mobile | `390–767px` | Single-column reading and form flow; condensed navigation. |
| Small mobile | `320–389px` | Single column; preserve all actions and readable numbers without horizontal overflow. |

### 5.4 Mobile principles

- Preserve reading order from title to key result to evidence and action.
- Keep the most important financial values visible without forcing sideways scrolling.
- Convert comparison columns into vertically ordered comparisons with their labels attached.
- Keep evidence links and validation reasons reachable.
- Keep action controls full-width only where that is necessary for touch usability; otherwise retain their natural width.
- Provide at least a `44 × 44px` touch target for primary interactive controls.
- Tables may use a deliberate mobile row/detail presentation, but must never silently hide financial fields.
- Do not remove the disclaimer on mobile.

---

## 6. Shared application shell and component system

### 6.1 Navigation rail

Purpose: make the product's six areas discoverable and keep the user's location clear.

Anatomy:

- Nexora wordmark.
- Six product destinations: Setup, Dashboard, Analysis, Evidence, Review and Report.
- Current destination indicator.
- Optional existing account/profile control at the bottom.

Behaviour:

- Active state uses the accent and a non-colour indicator.
- Inactive items remain readable.
- Keyboard users can reach every destination in logical order.
- On mobile, the rail collapses into a compact accessible navigation pattern.
- Do not show destinations as available when their route or product state is not yet accessible; use the actual application flow.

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

Do not invent a backend confidence taxonomy. If the API provides a confidence score or status, present it according to its actual meaning and thresholds. If it does not, use a neutral “Provisional” or “Not yet verified” state only when that state is supported by the response.

### 6.5 Financial summary figure

Anatomy:

- Clear metric label.
- Primary value with tabular numerals.
- Unit or currency context.
- Comparison period or assumption context where relevant.
- Evidence affordance.
- Provenance or stale-data marker where relevant.

Do not add arbitrary trend arrows, celebratory icons or comparison percentages without API-supplied data and meaning.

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

Do not label an option “best” unless the product and backend explicitly supply that decision and its rationale. Avoid sales-style recommendation treatments.

### 6.7 Validation checklist

Show validation as a list of explicit conditions, not an unexplained green tick.

Each item includes:

- Validation statement.
- Current status from the API.
- Explanation or failure reason where provided.
- Evidence or detail link where relevant.

A completed status must not be inferred from the absence of an error.

### 6.8 Action block

For consequential actions, present:

- What the user is being asked to do.
- The resulting state change in plain language.
- Validation readiness.
- The action control.
- A route to inspect the evidence and assumptions first.

Approve and Request changes must be disabled unless the API confirms that the run is at human review and validation has passed. A disabled action must expose a concise explanation of what is still required.

---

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

- Use a restrained goal-progress visual only if the API supplies the required series or values.
- If a projected range or probability distribution is provided, show its uncertainty honestly; do not reduce a distribution to a falsely precise single line.
- For option comparison, use aligned columns or a simple comparison table before considering more elaborate charts.
- Charts must have a clear title, axis labels, units, legend where needed and an accessible text/table equivalent.
- Avoid gradients, 3D chart effects, perspective grids, glow, and decorative chart animation.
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

- Present the seven stages in a clear sequence with the active stage visually distinct.
- Show completed, active, pending, failed and skipped states only where those states exist in the API contract.
- Give each stage a short explanation and any returned result summary.
- Keep technical details secondary until the user opens a stage.
- Show timestamps or duration only when provided by the API.
- If a stage fails, explain the returned error and preserve access to completed evidence.
- Do not fake progress percentages or animate an invented progress value.
- Polling, streaming or refresh behaviour must follow the actual API contract.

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

## 8. Motion design system

Motion is a functional layer of the product, not decoration. The physical reference is a weighted mechanical register: taut arrival, precise settling and no elastic bounce.

### 8.1 Motion principles

- One expressive job per moment.
- No idle breathing or infinite loops in the signed-in dashboard.
- No spring or rubber-band bounce for financial information.
- No continuous number counting for financial values.
- No scroll-jacking.
- No motion that makes a source, label, control or financial number harder to inspect.
- Cancel animations when their target is no longer present or the user navigates away.
- Do not animate every component as it enters the viewport.

### 8.2 Timing and easing tokens

| Token | Duration | Easing | Use |
|---|---:|---|---|
| `motion-instant` | 100ms | `cubic-bezier(0.2, 0, 0, 1)` | Focus and very small state changes. |
| `motion-fast` | 160ms | `cubic-bezier(0.2, 0, 0, 1)` | Hover, pressed and compact control states. |
| `motion-standard` | 240ms | `cubic-bezier(0.22, 1, 0.36, 1)` | Disclosure, selected state and panel transition. |
| `motion-emphasis` | 360ms | `cubic-bezier(0.22, 1, 0.36, 1)` | Major content change or stage focus. |
| `motion-chapter` | 520ms | `cubic-bezier(0.16, 1, 0.3, 1)` | A major page section transition when justified. |

Do not extend these timings merely to make the interface feel more animated. Avoid overshoot and bounce.

### 8.3 Motion sheet by screen

| Area | Trigger | Visual intent | Motion | Cancel / reduced-motion behaviour |
|---|---|---|---|---|
| Setup | Initial page ready | Establish form hierarchy | One restrained opacity/position arrival, 240ms | Render directly in final state. |
| Setup | Validation result | Connect error to the relevant field | Field-level border/focus transition, 160ms | Show the error text and focus target immediately. |
| Dashboard | Data becomes available | Let key outcomes settle into view | One group-level reveal, up to 360ms; no digit counting | Show final values immediately. |
| Dashboard | User changes selected option | Clarify which option is active | Selected state changes cleanly, 160–240ms | Switch state immediately. |
| Analysis | Active stage changes | Explain progression and focus | Active stage emphasis, 240–360ms | Update active state with no movement. |
| Evidence | Evidence detail opens | Preserve connection to originating claim | Short panel transition, 240ms | Open directly with focus placed in detail. |
| Review | Validation state changes | Make readiness status unmistakable | Crisp state switch, 160–240ms | Render status immediately with text. |
| Review | Approve / request changes submitted | Communicate a real pending request | Disable duplicate action and show pending state | No movement required; keep textual status. |
| Report | Report opens | Transition into a reading posture | Minimal page arrival, 240ms | Render directly. |

### 8.4 Scroll choreography

Use natural document scrolling. Scroll-based emphasis is permitted only when it clarifies the relationship between a narrative claim and supporting evidence. Do not pin large portions of the page or trap the user in a forced sequence.

### 8.5 Reduced motion

When `prefers-reduced-motion: reduce` is active:

- Remove non-essential transforms, parallax and scroll choreography.
- Replace animated entrances with immediate rendering.
- Keep all status changes, source links and evidence connections intact.
- Do not autoplay the launch ident.
- Offer a static poster and direct access to the application.
- Avoid flashing, rapid scale changes or simulated depth movement.

---

## 9. Nexora cinematic launch identity

### 9.1 Creative concept: “Intelligence, brought into focus”

Create an original 7–8 second ident. The visual metaphor is a precision instrument assembling a coherent picture from separate evidence paths. The animation should feel physical and engineered—not like a stock AI animation.

The scene is built from a warm, near-white field and a small number of dark graphite and muted-metal elements. Fine ruled paths and carefully machined planes move with measured precision. Independent paths align into a single architectural structure; negative space reveals an abstract **N** monogram. The wordmark **NEXORA AI** resolves after the structure settles.

The N mark must be original and geometrically simple enough to work as a static favicon, small interface mark and video end-frame. Do not imitate another company's identity.

### 9.2 Storyboard and timing

| Time | Scene | Action and intention |
|---|---|---|
| 0.0–1.0s | Signal | A fine graphite line appears on the warm field and moves with measured precision. A short tactile sound establishes the instrument-like quality. |
| 1.0–2.8s | Evidence paths | Several fine, independent paths and thin planes enter from separate directions. Their movement is deliberate and constrained; no particles or floating orbs. |
| 2.8–4.8s | Alignment | The planes register against one another like precision-machined parts. Their negative spaces begin to form the abstract N. A restrained metallic/paper resonance follows the alignment. |
| 4.8–6.2s | Identity reveal | The structure settles. The N mark becomes completely legible. The wordmark “NEXORA AI” appears with a crisp, restrained reveal. |
| 6.2–7.8s | Resolve | Hold the resolved identity long enough to read. The sound resolves and decays naturally. No extra slogan is required. |

Total target duration: **7.8 seconds**. The sequence must also remain understandable when played silently.

### 9.3 3D art direction

- Use precision-machined geometry, thin planes, ruled lines and controlled negative space.
- Materials should be restrained: graphite, matte ceramic, satin metal and warm paper-like surfaces.
- Avoid chrome excess, glossy plastic, emissive neon, star fields, particle clouds, floating spheres and generic neural-network imagery.
- Use orthographic or very restrained perspective; avoid dramatic camera distortion.
- Camera movement is minimal and purposeful. The object movement carries the reveal.
- The finished mark must be readable at small sizes and in a static frame.
- Produce a static fallback frame with the N mark and NEXORA AI wordmark.

### 9.4 Original sound direction

Create original sound design specifically for Nexora:

1. A short, low, tactile mechanical register at the signal arrival.
2. A subtle, dry resonance as the separate planes align.
3. A restrained tonal resolve as the N mark and wordmark settle.

No recognisable melody, borrowed sonic logo, stock cinematic boom, or copyrighted sound sample. Keep the sound short, controlled and quiet enough not to startle users. Mix and export a clean master plus the web playback audio track.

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

1. **Fintech theater:** neon, glow, glass, decorative 3D or ornamental surfaces that undermine institutional credibility.
2. **False certainty:** assumptions, estimates or provisional AI output presented like verified facts.
3. **Numeric instability:** shifting, jittering, inconsistent precision or animated financial figures that are difficult to verify.
4. **Weak alignment:** inconsistent baselines, ragged amount columns or arbitrary spacing.
5. **Container overload:** cards inside cards, excessive shadows or too many competing surface treatments.
6. **Decorative motion:** idle movement, stacked transitions, bounce or scroll effects with no informational purpose.
7. **Broken evidence chain:** financial figures without a reachable source, date and link.
8. **Unusable inspection:** inaccessible keyboard flow, missing reduced-motion behaviour, cramped mobile screens or evidence that disappears on small screens.
9. **Fake intelligence:** invented agent activity, fabricated progress, made-up confidence values or placeholder results shown as real.
10. **Premature action:** approval or change requests available before human review and validation have passed.
11. **Misleading certainty of outcome:** projections or probabilities presented as guarantees.
12. **Identity mismatch:** generic AI imagery, copied brand animation or a 3D treatment that does not reinforce Nexora's precise, evidence-led identity.

---

## 16. Design acceptance criteria

A screen is design-ready only when:

- Its purpose and primary user task are immediately understandable.
- Its information hierarchy follows the product's decision flow.
- Financial figures are stable, correctly labelled and API-sourced.
- The evidence behind each financial figure is reachable from that screen.
- Facts, assumptions, model outputs and provisional interpretations are distinguishable.
- Loading, empty, error and stale-data states have been designed.
- Keyboard and phone-width use are supported.
- Reduced-motion behaviour preserves the full task.
- Motion has a clear informational purpose and can be cancelled or removed.
- The exact disclaimer appears.
- The screen does not imply that Nexora executes trades.

The launch ident is accepted only when it is an original, playable 5–10 second video with original sound, replay and sound controls, autoplay-policy compliance, a static fallback and reduced-motion support.

---

## 17. Final design authority

This document is the master visual and interaction specification for Nexora AI frontend work. It replaces the earlier cash-flow/anomaly-specific reference material; no cash-flow ledger or anomaly-dashboard chapters are part of the Nexora product specification.

Zedan owns the frontend design and may revise this document as the product evolves. Implementers must follow this specification and the technical API documentation together. Where a visual requirement conflicts with an API limitation, document the missing requirement for the API owner rather than changing backend files or fabricating data.

The standard is simple: Nexora should look and behave like a serious, evidence-led financial decision instrument—quietly distinctive, technically precise, accessible, and always under the user's control.
