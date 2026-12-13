"use client";

import type { EvidenceDetail } from "@/components/evidence-reference";
import { Tag } from "@/components/tag";
import type { ApiError } from "@/lib/api/errors";
import type { Goal, PlanPreview } from "@/lib/api/types";
import { figuresFor as whoseFigures, GOAL_NOUN } from "@/lib/figures-for";
import { formatAmount, formatProbability } from "@/lib/format";
import { GOAL_TYPES } from "@/lib/goal-types";
import type { GoalErrors, GoalField, GoalFormValues } from "@/lib/goal-form";
import { previewEvidence } from "@/lib/preview-evidence";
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
  /** Problems with the inputs, such as the API's 422 field messages, shown on their rows. */
  fieldErrors?: GoalErrors;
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
export function ScenarioSummary({ values, preview, status, error, currentGoal, onRetry, onEdit, fieldErrors }: ScenarioSummaryProps) {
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
          <InputRow
            label="Planning for"
            value={values.goal_type ? GOAL_TYPES[values.goal_type].label : ""}
            plain
            field="goal_type"
            onEdit={onEdit}
            error={fieldErrors?.goal_type}
          />
          <InputRow
            label="Savings goal"
            value={values.target_amount}
            field="target_amount"
            onEdit={onEdit}
            error={fieldErrors?.target_amount}
          />
          <InputRow
            label="Time horizon"
            value={values.years}
            suffix="years"
            field="years"
            onEdit={onEdit}
            error={fieldErrors?.years}
          />
          <InputRow
            label="Current savings"
            value={values.current_savings}
            fallback="0"
            field="current_savings"
            onEdit={onEdit}
            error={fieldErrors?.current_savings}
          />
          <InputRow
            label="Monthly contribution"
            value={values.monthly_saving}
            fallback="0"
            field="monthly_saving"
            onEdit={onEdit}
            error={fieldErrors?.monthly_saving}
          />
          <InputRow
            label="Risk comfort"
            value={values.risk_comfort ? RISK_LABEL[values.risk_comfort] : ""}
            plain
            field="risk_comfort"
            onEdit={onEdit}
            error={fieldErrors?.risk_comfort}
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
            currentGoal={currentGoal}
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
  error,
}: {
  label: string;
  value: string;
  suffix?: string;
  fallback?: string;
  plain?: boolean;
  field: GoalField;
  onEdit?: (field: GoalField) => void;
  error?: string;
}) {
  const shown = value.trim() || fallback || "";
  return (
    <div data-invalid={error ? "" : undefined}>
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
            {error ? "Fix" : "Edit"}
            <span className="visually-hidden"> {label.toLowerCase()}</span>
          </button>
        ) : null}
      </dd>
      {error ? <dd className={styles.rowError}>{error}</dd> : null}
    </div>
  );
}

function PreviewFigures({
  preview,
  currentGoal,
  updating,
  error,
  onRetry,
}: {
  preview: PlanPreview;
  currentGoal: Goal | null;
  updating: boolean;
  error: ApiError | null;
  onRetry: () => void;
}) {
  const { goal } = preview;
  // Which goal these figures belong to: every label says so when it is not the person's own.
  const figuresFor = whoseFigures(goal, currentGoal);
  const example = figuresFor === "example-goal";
  const stale = figuresFor === "other-goal";
  const noun = GOAL_NOUN[figuresFor];
  const forGoal = figuresFor === "your-goal" ? "" : ` for ${noun}`;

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
        ) : example ? (
          <p>
            <Tag kind="provisional">Example goal</Tag> Mock mode only has figures for one example goal,
            so these figures are not for your inputs. With the live API, Nexora returns figures for
            your own goal.
          </p>
        ) : stale ? (
          <p>
            <Tag kind="stale">Out of date</Tag> These figures were returned for different inputs
            from the ones in the form.
          </p>
        ) : null}
      </div>

      <div className={styles.figures} data-stale={stale || updating ? "" : undefined}>
        <p className={styles.computedFor}>
          Returned for {example ? "the example goal" : stale ? "your earlier goal" : "a goal"} of{" "}
          <span className="num">{formatAmount(goal.target_amount)}</span>{" "}
          over <span className="num">{goal.years}</span> years, with{" "}
          <span className="num">{formatAmount(goal.current_savings)}</span> today and{" "}
          <span className="num">{formatAmount(goal.monthly_saving)}</span> a month.
        </p>

        <dl className={styles.figureList}>
          <Figure
            id="future-value"
            label={`Estimated value after ${goal.years} years${forGoal}`}
            note="Nominal, before inflation"
            value={formatAmount(preview.future_value)}
            detail={previewEvidence(
              preview,
              "future_value",
              "Current savings plus monthly contributions, grown at the expected return with monthly compounding.",
            )}
          />
          <Figure
            id="real-value"
            label={`Today's-money value${forGoal}`}
            note="The same estimate, adjusted for inflation"
            value={formatAmount(preview.real_value)}
            detail={previewEvidence(
              preview,
              "real_value",
              "The nominal estimate above, adjusted to today's money using the inflation assumption.",
            )}
          />
          <Figure
            id="probability"
            label={`Probability of reaching ${noun === "your goal" ? "the goal" : noun}`}
            note="In today's money, across simulated market paths"
            value={formatProbability(preview.p_goal_real)}
            detail={previewEvidence(
              preview,
              "p_goal_real",
              "Monte Carlo simulation: the share of simulated paths, at the volatility assumption, that end at or above the goal in today's money. An estimate, not a forecast.",
            )}
          />
          <Figure
            id="required-monthly"
            label={`Monthly contribution needed${forGoal}`}
            note="To reach the goal in today's money"
            value={formatAmount(preview.required_monthly_saving)}
            detail={previewEvidence(
              preview,
              "required_monthly_saving",
              "The end-of-month amount that reaches the goal in today's money at the expected return and inflation assumptions.",
            )}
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
  detail,
}: {
  id: string;
  label: string;
  note: string;
  value: string;
  detail: EvidenceDetail;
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
              <dd>{detail.source}</dd>
            </div>
            <div>
              <dt>Method</dt>
              <dd>{detail.method}</dd>
            </div>
            <div>
              <dt>Date</dt>
              <dd>{detail.date ?? <Tag kind="provisional">Not provided by the API</Tag>}</dd>
            </div>
            <div>
              <dt>Link</dt>
              <dd>
                {detail.url ? (
                  <a href={detail.url} target="_blank" rel="noopener noreferrer">
                    Open the source<span className="visually-hidden"> (opens in a new tab)</span>
                  </a>
                ) : (
                  "None. The engine computed this figure; there is no external source."
                )}
              </dd>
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
