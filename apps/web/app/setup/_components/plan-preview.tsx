"use client";

import { Tag } from "@/components/tag";
import type { ApiError } from "@/lib/api/errors";
import type { PlanPreview as PlanPreviewData } from "@/lib/api/provisional";
import type { Goal } from "@/lib/api/types";
import { formatAmount, formatProbability, formatRate } from "@/lib/format";
import { sameGoal } from "@/lib/goal-form";
import styles from "../setup.module.css";

export type PreviewStatus = "idle" | "loading" | "ready" | "error";

interface PlanPreviewProps {
  preview: PlanPreviewData | null;
  status: PreviewStatus;
  error: ApiError | null;
  /** The valid goal on screen now, or null while the form is incomplete. */
  currentGoal: Goal | null;
  onRetry: () => void;
}

const RISK_LABEL: Record<Goal["risk_comfort"], string> = {
  cautious: "cautious",
  balanced: "balanced",
  bold: "bold",
};

export function PlanPreview({ preview, status, error, currentGoal, onRetry }: PlanPreviewProps) {
  const updating = status === "loading" && currentGoal !== null;

  return (
    <div className={styles.preview} aria-busy={updating || undefined}>
      <div className={styles.previewHead}>
        <h2 id="preview-heading" className={styles.sectionTitle}>
          Plan preview
        </h2>
        <p className={styles.previewScope}>Amounts in AED</p>
      </div>

      {preview ? (
        <PreviewFigures
          preview={preview}
          stale={!currentGoal || !sameGoal(preview.goal, currentGoal)}
          updating={updating}
          error={status === "error" ? error : null}
          onRetry={onRetry}
        />
      ) : updating ? (
        <PreviewSkeleton />
      ) : status === "error" && error ? (
        <div className={styles.previewMessage} role="alert">
          <p>
            <Tag kind="error">Preview failed</Tag>
          </p>
          <p>{error.message}</p>
          <button type="button" className={styles.secondaryButton} onClick={onRetry}>
            Try again
          </button>
        </div>
      ) : (
        <div className={styles.previewMessage}>
          <p>
            Enter a goal amount, the years to invest and your risk comfort. The preview appears
            here as soon as those are filled in.
          </p>
          <p className={styles.help}>
            The preview is a quick calculation by the Nexora engine. It runs no agents and gathers
            no market data.
          </p>
        </div>
      )}
    </div>
  );
}

function PreviewFigures({
  preview,
  stale,
  updating,
  error,
  onRetry,
}: {
  preview: PlanPreviewData;
  stale: boolean;
  updating: boolean;
  error: ApiError | null;
  onRetry: () => void;
}) {
  const { goal, assumptions } = preview;

  return (
    <>
      <div className={styles.previewNotice} aria-live="polite">
        {updating ? (
          <p className={styles.noticeQuiet}>Updating the preview for your new inputs…</p>
        ) : error ? (
          <div className={styles.noticeError} role="alert">
            <p>
              <Tag kind="error">Update failed</Tag> {error.message}
            </p>
            <button type="button" className={styles.secondaryButton} onClick={onRetry}>
              Try again
            </button>
          </div>
        ) : stale ? (
          <p className={styles.noticeStale}>
            <Tag kind="stale">Out of date</Tag> These figures are for different inputs than the
            ones in the form.
          </p>
        ) : null}
      </div>

      <div className={styles.figures} data-stale={stale || updating ? "" : undefined}>
        <p className={styles.computedFor}>
          For a goal of <span className="num">{formatAmount(goal.target_amount)}</span> in{" "}
          <span className="num">{goal.years}</span> years, starting with{" "}
          <span className="num">{formatAmount(goal.current_savings)}</span> and adding{" "}
          <span className="num">{formatAmount(goal.monthly_saving)}</span> a month, with{" "}
          {RISK_LABEL[goal.risk_comfort]} risk comfort.
        </p>

        <dl className={styles.figureList}>
          <Figure
            id="future-value"
            label={`Value after ${goal.years} years`}
            note="Before inflation"
            value={formatAmount(preview.future_value)}
            tag={<Tag kind="estimate">Estimate</Tag>}
            method="Savings today plus the monthly amounts, grown at the expected return with monthly compounding."
          />
          <Figure
            id="real-value"
            label="Value in today's money"
            note={`After ${formatRate(assumptions.inflation)} inflation a year`}
            value={formatAmount(preview.real_value)}
            tag={<Tag kind="estimate">Estimate</Tag>}
            method="The value above, adjusted for inflation to today's money."
          />
          <Figure
            id="probability"
            label="Chance of reaching the goal"
            note="In today's money, across simulated market paths"
            value={formatProbability(preview.p_goal_real)}
            tag={<Tag kind="provisional">Simulation</Tag>}
            method="Monte Carlo simulation: the share of simulated paths, at the volatility below, that end at or above the goal in today's money. It is an estimate, not a forecast."
          />
          <Figure
            id="required-monthly"
            label="Monthly saving needed"
            note="To reach the goal in today's money"
            value={formatAmount(preview.required_monthly_saving)}
            tag={<Tag kind="estimate">Estimate</Tag>}
            method="The end-of-month amount that reaches the goal in today's money, at the expected return and inflation below."
          />
        </dl>

        <section className={styles.assumptions} aria-labelledby="assumptions-heading">
          <div className={styles.assumptionsHead}>
            <h3 id="assumptions-heading" className={styles.subTitle}>
              Assumptions
            </h3>
            <Tag kind="assumption">Not your inputs</Tag>
          </div>
          <p className={styles.help}>
            Set by Nexora for this preview. Every figure above depends on them.
          </p>
          <dl className={styles.assumptionList}>
            <div>
              <dt>Expected return</dt>
              <dd className="num">{formatRate(assumptions.annual_rate)} a year</dd>
            </div>
            <div>
              <dt>Inflation</dt>
              <dd className="num">{formatRate(assumptions.inflation)} a year</dd>
            </div>
            <div>
              <dt>Volatility</dt>
              <dd className="num">{formatRate(assumptions.volatility)} a year</dd>
            </div>
          </dl>
        </section>
      </div>
    </>
  );
}

function Figure({
  id,
  label,
  note,
  value,
  tag,
  method,
}: {
  id: string;
  label: string;
  note: string;
  value: string;
  tag: React.ReactNode;
  method: string;
}) {
  return (
    <div className={styles.figure}>
      <dt className={styles.figureLabel}>
        <span>{label}</span>
        <span className={styles.figureNote}>{note}</span>
      </dt>
      <dd className={`${styles.figureValue} num`}>{value}</dd>
      <dd className={styles.figureMeta}>
        {tag}
        <details className={styles.source}>
          <summary>
            Source<span className="visually-hidden"> for {label.toLowerCase()}</span>
          </summary>
          <dl className={styles.sourceList} id={`${id}-source`}>
            <div>
              <dt>Source</dt>
              <dd>
                Nexora engine, from the inputs and assumptions on this panel. No external data.
              </dd>
            </div>
            <div>
              <dt>Method</dt>
              <dd>{method}</dd>
            </div>
            <div>
              <dt>Date</dt>
              <dd>
                <Tag kind="provisional">Not provided by the API</Tag>
              </dd>
            </div>
            <div>
              <dt>Link</dt>
              <dd>None: the engine computed this figure itself.</dd>
            </div>
          </dl>
        </details>
      </dd>
    </div>
  );
}

function PreviewSkeleton() {
  return (
    <div className={styles.skeleton} role="status">
      <span className="visually-hidden">Loading the preview</span>
      {[0, 1, 2, 3].map((row) => (
        <div key={row} className={styles.skeletonRow} aria-hidden="true">
          <span className={styles.skeletonLabel} />
          <span className={styles.skeletonValue} />
        </div>
      ))}
    </div>
  );
}
