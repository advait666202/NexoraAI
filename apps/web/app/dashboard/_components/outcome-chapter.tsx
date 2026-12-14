"use client";

import { useRef } from "react";
import { EvidenceReference } from "@/components/evidence-reference";
import { EngineWorkings } from "./engine-workings";
import { RangeOfOutcomes } from "./range-of-outcomes";
import { Tag } from "@/components/tag";
import type { ApiError } from "@/lib/api/errors";
import type { Goal, PlanPreview } from "@/lib/api/types";
import { type FiguresFor, GOAL_NAME, GOAL_NOUN } from "@/lib/figures-for";
import { formatAmount, formatProbability, formatRate } from "@/lib/format";
import { previewEvidence } from "@/lib/preview-evidence";
import { DotField } from "@/components/dots/dot-field";
import type { DotShape } from "@/components/dots/shapes";
import { MOTION, MOTION_QUERIES, gsap, useGSAP } from "@/lib/gsap";
import styles from "../dashboard.module.css";

interface OutcomeChapterProps {
  id: string;
  goal: Goal;
  preview: {
    loading: boolean;
    data: PlanPreview | null;
    error: ApiError | null;
    figuresFor: FiguresFor;
    stale: boolean;
  };
  onRetry: () => void;
}

/**
 * One estimate as a halftone bar, to scale on the shared axis. Nominal is drawn at a lighter
 * tone than today's money. Drawing geometry only: no number is derived or shown.
 */
function barShape(value: number, max: number, tone: string): DotShape {
  return {
    ink: (ctx, w, h) => {
      ctx.globalAlpha = tone === "nominal" ? 0.42 : 1;
      ctx.fillRect(0, h * 0.12, (value / max) * w, h * 0.76);
    },
  };
}

/** Round tick steps, smallest first. */
const TICK_STEPS = [
  50_000, 100_000, 250_000, 500_000, 1_000_000, 2_000_000, 2_500_000, 5_000_000, 10_000_000, 20_000_000,
  25_000_000, 50_000_000, 100_000_000,
];
const MAX_INTERVALS = 4;

/**
 * The axis: the smallest round step that covers the goal and both values in at most four
 * intervals, so the tick labels never collide. Drawing geometry only; no figure is derived.
 */
function axisScale(values: number[]): { max: number; step: number } {
  const top = Math.max(...values, 1);
  const step =
    TICK_STEPS.find((candidate) => Math.ceil(top / candidate) <= MAX_INTERVALS) ??
    Math.ceil(top / MAX_INTERVALS / 100_000_000) * 100_000_000;
  return { max: Math.max(step, Math.ceil(top / step) * step), step };
}

/**
 * The signature instrument: the goal as a fixed mark and the two estimates as bars on one
 * AED axis. Bar lengths are drawing geometry only; no derived number is ever shown.
 */
export function OutcomeChapter({ id, goal, preview, onRetry }: OutcomeChapterProps) {
  const rootRef = useRef<HTMLElement>(null);
  const data = preview.data;

  // Motion (design.md 8.3, Dashboard): one group reveal when the figures arrive, and the
  // instrument registers once when it scrolls into view. Values never count or move.
  useGSAP(
    () => {
      if (!data) return;
      const mm = gsap.matchMedia();
      mm.add(MOTION_QUERIES.full, () => {
        gsap.from("[data-reveal]", {
          opacity: 0,
          y: 8,
          duration: MOTION.emphasis,
          ease: "nexora-emphasis",
          stagger: 0.04,
        });
        const timeline = gsap.timeline({
          scrollTrigger: { trigger: "[data-instrument]", start: "top 82%", once: true },
        });
        // The goal mark registers first; the dot bars then assemble on their own.
        timeline.from("[data-goal-mark]", {
          scaleY: 0,
          transformOrigin: "50% 100%",
          duration: MOTION.standard,
          ease: "nexora-emphasis",
        });
      });
      return () => mm.revert();
    },
    { scope: rootRef, dependencies: [Boolean(data)] },
  );

  return (
    <section id={id} ref={rootRef} className={styles.chapter} aria-labelledby={`${id}-title`}>
      <div className={styles.chapterHead}>
        <h2 id={`${id}-title`}>Outcome against the goal</h2>
        <p className={styles.scope}>Amounts in AED</p>
      </div>

      <div className={styles.notice} aria-live="polite">
        {preview.loading && data ? <p>Updating the estimate for your goal…</p> : null}
        {preview.figuresFor === "example-goal" ? (
          <p>
            <Tag kind="provisional">Example goal</Tag> Every figure in this chapter is for the example
            goal, not for the goal you set up.
          </p>
        ) : null}
        {!preview.loading && preview.stale ? (
          <p>
            <Tag kind="stale">Out of date</Tag> These figures were returned for your earlier goal, not
            for your current goal.
          </p>
        ) : null}
        {preview.error && data ? (
          <p role="alert">
            <Tag kind="alert">Update failed</Tag> {preview.error.message}{" "}
            <button type="button" className={styles.textButton} onClick={onRetry}>
              Try again
            </button>
          </p>
        ) : null}
      </div>

      {data ? (
        <>
          <OutcomeFigures
            goal={goal}
            data={data}
            figuresFor={preview.figuresFor}
            stale={preview.stale || preview.loading}
          />
          <RangeOfOutcomes data={data} figuresFor={preview.figuresFor} />
          <EngineWorkings data={data} />
        </>
      ) : preview.error ? (
        <div className={styles.stateBlock} role="alert">
          <p>
            <Tag kind="alert">Estimate unavailable</Tag>
          </p>
          <p>{preview.error.message}</p>
          <button type="button" className={styles.secondaryButton} onClick={onRetry}>
            Try again
          </button>
        </div>
      ) : (
        <div className={styles.instrumentSkeleton} role="status">
          <span className="visually-hidden">Loading the estimate</span>
          <span aria-hidden="true" />
          <span aria-hidden="true" />
          <span aria-hidden="true" />
        </div>
      )}
    </section>
  );
}

function OutcomeFigures({
  goal,
  data,
  figuresFor,
  stale,
}: {
  goal: Goal;
  data: PlanPreview;
  figuresFor: FiguresFor;
  stale: boolean;
}) {
  const ownGoal = figuresFor === "your-goal";
  const noun = GOAL_NOUN[figuresFor];
  const target = data.goal.target_amount;
  const { max, step } = axisScale([target, data.future_value, data.real_value]);
  const position = (value: number) => `${(value / max) * 100}%`;
  const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, index) => index * step);

  const bars = [
    {
      key: "nominal",
      label: `Estimated value after ${data.goal.years} years`,
      note: "Nominal, before inflation",
      value: data.future_value,
      tone: "nominal",
      evidence: previewEvidence(
        data,
        "future_value",
        "Current savings plus monthly contributions, grown at the expected return with monthly compounding.",
      ),
    },
    {
      key: "real",
      label: "Today's-money value",
      note: `After ${formatRate(data.assumptions.inflation)} inflation a year`,
      value: data.real_value,
      tone: "real",
      evidence: previewEvidence(
        data,
        "real_value",
        "The nominal estimate, adjusted to today's money using the inflation assumption.",
      ),
    },
  ];

  return (
    <div className={styles.figuresBlock} data-stale={stale ? "" : undefined}>
      <figure className={styles.instrument} data-instrument data-reveal aria-labelledby="instrument-title">
        <figcaption id="instrument-title" className={styles.instrumentTitle}>
          Estimated value at year {data.goal.years} against {noun}
        </figcaption>

        <p className={styles.goalLegend}>
          <span className={styles.goalLegendMark} aria-hidden="true" />
          <span className="num">
            {GOAL_NAME[figuresFor]} {formatAmount(target)}
          </span>
        </p>

        <div className={styles.instrumentBody}>
          {bars.map((bar) => (
            <div key={bar.key} className={styles.instrumentRow}>
              <div className={styles.rowLabel}>
                <span>{bar.label}</span>
                <span className={styles.rowNote}>{bar.note}</span>
              </div>
              <div className={styles.track} aria-hidden="true">
                {/* Narrow screens: the bars stack, so each track carries its own goal line. */}
                <span className={styles.trackGoal} style={{ left: position(target) }} />
                <DotField
                  shape={barShape(bar.value, max, bar.tone)}
                  shapeKey={`${bar.key}-${bar.value}-${max}`}
                  cell={6}
                  intro="sweep"
                  introDuration={1.2}
                  interactive
                />
              </div>
              <p className={`${styles.rowValue} num`}>{formatAmount(bar.value)}</p>
              <div className={styles.rowEvidence}>
                <EvidenceReference subject={bar.label.toLowerCase()} detail={bar.evidence} />
              </div>
            </div>
          ))}

          <div className={styles.axisRow} aria-hidden="true">
            <span />
            <div className={styles.axis}>
              {ticks.map((tick) => (
                <span key={tick} className={`${styles.tick} num`} style={{ left: position(tick) }}>
                  {formatAmount(tick)}
                </span>
              ))}
            </div>
          </div>

          {/* The goal: a fixed mark across both tracks, labelled with the user's own amount. */}
          <div className={styles.goalLayer} aria-hidden="true">
            <span />
            <div className={styles.goalTrack}>
              <span className={styles.goalMark} data-goal-mark style={{ left: position(target) }}>
                <span className={`${styles.goalLabel} num`}>
                  {GOAL_NAME[figuresFor]} {formatAmount(target)}
                </span>
              </span>
            </div>
          </div>
        </div>

        <p className={styles.instrumentNote}>
          Bars are estimates from the planning assumptions, not guaranteed results. The goal mark is
          the goal these estimates were returned for.
        </p>
      </figure>

      <dl className={styles.keyFigures}>
        <div className={styles.keyFigure} data-reveal>
          <dt>Probability of reaching {noun}</dt>
          <dd className={`${styles.keyValue} num`}>{formatProbability(data.p_goal_real)}</dd>
          <dd className={styles.keyNote}>
            Share of simulated market paths that end at or above {noun} in today&apos;s money. An
            estimate, not a forecast.
          </dd>
          <dd>
            <EvidenceReference
              subject={`probability of reaching ${noun}`}
              detail={previewEvidence(
                data,
                "p_goal_real",
                `Monte Carlo simulation at ${formatRate(data.assumptions.volatility)} volatility a year.`,
              )}
            />
          </dd>
        </div>
        <div className={styles.keyFigure} data-reveal>
          <dt>Monthly contribution needed{ownGoal ? null : ` for ${noun}`}</dt>
          <dd className={`${styles.keyValue} num`}>{formatAmount(data.required_monthly_saving)}</dd>
          <dd className={styles.keyNote}>
            {ownGoal ? (
              <>
                To reach the goal in today&apos;s money. You entered{" "}
                <span className="num">{formatAmount(goal.monthly_saving)}</span> a month.
              </>
            ) : (
              <>To reach {noun} in today&apos;s money.</>
            )}
          </dd>
          <dd>
            <EvidenceReference
              subject={`monthly contribution needed for ${noun}`}
              detail={previewEvidence(
                data,
                "required_monthly_saving",
                "The end-of-month amount that reaches the goal in today's money at the expected return and inflation assumptions.",
              )}
            />
          </dd>
        </div>
        {ownGoal ? (
          <div className={styles.keyFigure} data-reveal>
            <dt>Time horizon</dt>
            <dd className={`${styles.keyValue} num`}>{data.goal.years} years</dd>
            <dd className={styles.keyNote}>Your input. Every estimate on this page is for this horizon.</dd>
            <dd>
              <Tag kind="input">User-provided</Tag>
            </dd>
          </div>
        ) : (
          <div className={styles.keyFigure} data-reveal>
            <dt>Horizon these figures use</dt>
            <dd className={`${styles.keyValue} num`}>{data.goal.years} years</dd>
            <dd className={styles.keyNote}>
              The horizon of {noun}. Every estimate on this page is for it.
              {goal.years !== data.goal.years || figuresFor !== "example-goal" ? (
                <>
                  {" "}
                  Your own horizon is <span className="num">{goal.years}</span> years.
                </>
              ) : null}
            </dd>
            <dd>
              {figuresFor === "example-goal" ? (
                <Tag kind="provisional">Example goal</Tag>
              ) : (
                <Tag kind="stale">Out of date</Tag>
              )}
            </dd>
          </div>
        )}
      </dl>
    </div>
  );
}
