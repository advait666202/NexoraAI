"use client";

import { Tag } from "@/components/tag";
import type { ApiError } from "@/lib/api/errors";
import type { PlanPreview } from "@/lib/api/provisional";
import type { Goal } from "@/lib/api/types";
import { formatAmount, formatProbability } from "@/lib/format";
import { type GoalField, type GoalFormValues, sameGoal } from "@/lib/goal-form";
import styles from "../setup.module.css";

export type PreviewStatus = "idle" | "loading" | "ready" | "error";

interface ScenarioSummaryProps {
  values: GoalFormValues;
  preview: PlanPreview | null;
  status: PreviewStatus;
  error: ApiError | null;
  /** The valid goal on screen now, or null while the form is incomplete. */
  currentGoal: Goal | null;
  onRetry: () => void;
  /** Sends the person back to the step that asks for this field. */
  onEdit?: (field: GoalField) => void;
}

const RISK_LABEL: Record<Goal["risk_comfort"], string> = {
  cautious: "Cautious",
  balanced: "Balanced",
  bold: "Bold",
};

/**
 * design.md 7.1: a concise summary of the entered scenario, kept visible on desktop, plus
 * the quick preview the API returns. User inputs and model outputs are labelled apart.
 */
export function ScenarioSummary({ values, preview, status, error, currentGoal, onRetry, onEdit }: ScenarioSummaryProps) {
  const updating = status === "loading" && currentGoal !== null;

  return (
    <div className={styles.summary}>
      <div className={styles.summaryHead}>
        <h2 id="summary-heading" className={styles.sectionTitle}>
          Scenario summary
        </h2>
        <p className={styles.scope}>Amounts in AED</p>
      </div>

      <section className={styles.summaryBlock} aria-labelledby="inputs-heading">
        <div className={styles.blockHead}>
          <h3 id="inputs-heading" className={styles.blockTitle}>
            Your inputs
          </h3>
          <Tag kind="input">User-provided</Tag>
        </div>
        <dl className={styles.inputList}>
          <InputRow label="Savings goal" value={values.target_amount} field="target_amount" onEdit={onEdit} />
          <InputRow label="Time horizon" value={values.years} suffix="years" field="years" onEdit={onEdit} />
          <InputRow
            label="Current savings"
            value={values.current_savings}
            fallback="0"
            field="current_savings"
            onEdit={onEdit}
          />
          <InputRow
            label="Monthly contribution"
            value={values.monthly_saving}
            fallback="0"
            field="monthly_saving"
            onEdit={onEdit}
          />
          <InputRow
            label="Risk comfort"
            value={values.risk_comfort ? RISK_LABEL[values.risk_comfort] : ""}
            plain
            field="risk_comfort"
            onEdit={onEdit}
          />
        </dl>
      </section>

      <section
        className={styles.summaryBlock}
        aria-labelledby="preview-heading"
        aria-busy={updating || undefined}
      >
        <div className={styles.blockHead}>
          <h3 id="preview-heading" className={styles.blockTitle}>
            Quick preview
          </h3>
          <Tag kind="model">Model output</Tag>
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
          <div className={styles.blockMessage} role="alert">
            <p>
              <Tag kind="alert">Preview failed</Tag>
            </p>
            <p>{error.message}</p>
            <button type="button" className={styles.secondaryButton} onClick={onRetry}>
              Try again
            </button>
          </div>
        ) : (
          <div className={styles.blockMessage}>
            <p>
              The preview appears here once the savings goal, time horizon and risk comfort are
              filled in.
            </p>
            <p className={styles.help}>
              It is a quick calculation by the Nexora engine. It runs no agents and gathers no
              market data.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}

function InputRow({
  label,
  value,
  suffix,
  fallback,
  plain = false,
  field,
  onEdit,
}: {
  label: string;
  value: string;
  suffix?: string;
  fallback?: string;
  plain?: boolean;
  field: GoalField;
  onEdit?: (field: GoalField) => void;
}) {
  const shown = value.trim() || fallback || "";
  return (
    <div>
      <dt>{label}</dt>
      <dd className={plain ? undefined : "num"}>
        {shown ? (
          <>
            {shown}
            {suffix ? ` ${suffix}` : ""}
          </>
        ) : (
          <span className={styles.pending}>Not entered</span>
        )}
        {onEdit ? (
          <button type="button" className={styles.editButton} onClick={() => onEdit(field)}>
            Edit<span className="visually-hidden"> {label.toLowerCase()}</span>
          </button>
        ) : null}
      </dd>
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
  preview: PlanPreview;
  stale: boolean;
  updating: boolean;
  error: ApiError | null;
  onRetry: () => void;
}) {
  const { goal } = preview;

  return (
    <>
      <div className={styles.notice} aria-live="polite">
        {updating ? (
          <p className={styles.noticeQuiet}>Updating the preview for your new inputs…</p>
        ) : error ? (
          <div className={styles.noticeStack} role="alert">
            <p>
              <Tag kind="alert">Update failed</Tag> {error.message}
            </p>
            <button type="button" className={styles.secondaryButton} onClick={onRetry}>
              Try again
            </button>
          </div>
        ) : stale ? (
          <p>
            <Tag kind="stale">Out of date</Tag> These figures were returned for different inputs
            from the ones in the form.
          </p>
        ) : null}
      </div>

      <div className={styles.figures} data-stale={stale || updating ? "" : undefined}>
        <p className={styles.computedFor}>
          Returned for a goal of <span className="num">{formatAmount(goal.target_amount)}</span>{" "}
          over <span className="num">{goal.years}</span> years, with{" "}
          <span className="num">{formatAmount(goal.current_savings)}</span> today and{" "}
          <span className="num">{formatAmount(goal.monthly_saving)}</span> a month.
        </p>

        <dl className={styles.figureList}>
          <Figure
            id="future-value"
            label={`Estimated value after ${goal.years} years`}
            note="Nominal, before inflation"
            value={formatAmount(preview.future_value)}
            method="Current savings plus monthly contributions, grown at the expected return with monthly compounding."
          />
          <Figure
            id="real-value"
            label="Today's-money value"
            note="The same estimate, adjusted for inflation"
            value={formatAmount(preview.real_value)}
            method="The nominal estimate above, adjusted to today's money using the inflation assumption."
          />
          <Figure
            id="probability"
            label="Probability of reaching the goal"
            note="In today's money, across simulated market paths"
            value={formatProbability(preview.p_goal_real)}
            method="Monte Carlo simulation: the share of simulated paths, at the volatility assumption, that end at or above the goal in today's money. An estimate, not a forecast."
          />
          <Figure
            id="required-monthly"
            label="Monthly contribution needed"
            note="To reach the goal in today's money"
            value={formatAmount(preview.required_monthly_saving)}
            method="The end-of-month amount that reaches the goal in today's money at the expected return and inflation assumptions."
          />
        </dl>
      </div>
    </>
  );
}

function Figure({
  id,
  label,
  note,
  value,
  method,
}: {
  id: string;
  label: string;
  note: string;
  value: string;
  method: string;
}) {
  return (
    <div className={styles.figure}>
      <dt className={styles.figureLabel}>
        <span>{label}</span>
        <span className={styles.figureNote}>{note}</span>
      </dt>
      <dd className={`${styles.figureValue} num`}>{value}</dd>
      <dd className={styles.figureEvidence}>
        <details className={styles.evidence}>
          <summary>
            Evidence<span className="visually-hidden"> for {label.toLowerCase()}</span>
          </summary>
          <dl className={styles.evidenceList} id={`${id}-evidence`}>
            <div>
              <dt>Source</dt>
              <dd>Nexora engine, from your inputs and the planning assumptions.</dd>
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
              <dd>None. The engine computed this figure; there is no external source.</dd>
            </div>
            <div>
              <dt>Status</dt>
              <dd>
                <Tag kind="model">Model output</Tag>
              </dd>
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
