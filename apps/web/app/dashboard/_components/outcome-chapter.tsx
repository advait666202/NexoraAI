"use client";

import { useRef } from "react";
import { EvidenceReference, type EvidenceDetail } from "@/components/evidence-reference";
import { Tag } from "@/components/tag";
import type { ApiError } from "@/lib/api/errors";
import type { PlanPreview } from "@/lib/api/provisional";
import type { Goal } from "@/lib/api/types";
import { formatAmount, formatProbability, formatRate } from "@/lib/format";
import { DotField } from "@/components/dots/dot-field";
import type { DotShape } from "@/components/dots/shapes";
import { MOTION, MOTION_QUERIES, gsap, useGSAP } from "@/lib/gsap";
import styles from "../dashboard.module.css";

interface OutcomeChapterProps {
  id: string;
  goal: Goal;
  preview: { loading: boolean; data: PlanPreview | null; error: ApiError | null; stale: boolean };
  onRetry: () => void;
}

const ENGINE = "Nexora engine, from your inputs and the planning assumptions.";

function engineEvidence(method: string): EvidenceDetail {
  return { source: ENGINE, method, date: null, url: null, status: { kind: "model", label: "Model output" } };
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

/** Round the axis up to the next half million so the goal and both values sit inside it. */
function axisMax(values: number[]): number {
  const step = 500_000;
  return Math.max(step, Math.ceil(Math.max(...values) / step) * step);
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
        {!preview.loading && preview.stale ? (
          <p>
            <Tag kind="stale">Out of date</Tag> These figures were returned for different inputs
            from your current goal.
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
        <OutcomeFigures goal={goal} data={data} stale={preview.stale || preview.loading} />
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

function OutcomeFigures({ goal, data, stale }: { goal: Goal; data: PlanPreview; stale: boolean }) {
  const target = data.goal.target_amount;
  const max = axisMax([target, data.future_value, data.real_value]);
  const position = (value: number) => `${(value / max) * 100}%`;
  const ticks = Array.from({ length: max / 500_000 + 1 }, (_, index) => index * 500_000);

  const bars = [
    {
      key: "nominal",
      label: `Estimated value after ${data.goal.years} years`,
      note: "Nominal, before inflation",
      value: data.future_value,
      tone: "nominal",
      evidence: engineEvidence(
        "Current savings plus monthly contributions, grown at the expected return with monthly compounding.",
      ),
    },
    {
      key: "real",
      label: "Today's-money value",
      note: `After ${formatRate(data.assumptions.inflation)} inflation a year`,
      value: data.real_value,
      tone: "real",
      evidence: engineEvidence("The nominal estimate, adjusted to today's money using the inflation assumption."),
    },
  ];

  return (
    <div className={styles.figuresBlock} data-stale={stale ? "" : undefined}>
      <figure className={styles.instrument} data-instrument data-reveal aria-labelledby="instrument-title">
        <figcaption id="instrument-title" className={styles.instrumentTitle}>
          Estimated value at year {data.goal.years} against your goal
        </figcaption>

        <div className={styles.instrumentBody}>
          {bars.map((bar) => (
            <div key={bar.key} className={styles.instrumentRow}>
              <div className={styles.rowLabel}>
                <span>{bar.label}</span>
                <span className={styles.rowNote}>{bar.note}</span>
              </div>
              <div className={styles.track} aria-hidden="true">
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
                <span className={`${styles.goalLabel} num`}>Goal {formatAmount(target)}</span>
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
          <dt>Probability of reaching the goal</dt>
          <dd className={`${styles.keyValue} num`}>{formatProbability(data.p_goal_real)}</dd>
          <dd className={styles.keyNote}>
            Share of simulated market paths that end at or above the goal in today&apos;s money. An
            estimate, not a forecast.
          </dd>
          <dd>
            <EvidenceReference
              subject="probability of reaching the goal"
              detail={engineEvidence(
                `Monte Carlo simulation at ${formatRate(data.assumptions.volatility)} volatility a year.`,
              )}
            />
          </dd>
        </div>
        <div className={styles.keyFigure} data-reveal>
          <dt>Monthly contribution needed</dt>
          <dd className={`${styles.keyValue} num`}>{formatAmount(data.required_monthly_saving)}</dd>
          <dd className={styles.keyNote}>
            To reach the goal in today&apos;s money. You entered{" "}
            <span className="num">{formatAmount(goal.monthly_saving)}</span> a month.
          </dd>
          <dd>
            <EvidenceReference
              subject="monthly contribution needed"
              detail={engineEvidence(
                "The end-of-month amount that reaches the goal in today's money at the expected return and inflation assumptions.",
              )}
            />
          </dd>
        </div>
        <div className={styles.keyFigure} data-reveal>
          <dt>Time horizon</dt>
          <dd className={`${styles.keyValue} num`}>{data.goal.years} years</dd>
          <dd className={styles.keyNote}>Your input. Every estimate on this page is for this horizon.</dd>
          <dd>
            <Tag kind="input">User-provided</Tag>
          </dd>
        </div>
      </dl>
    </div>
  );
}
