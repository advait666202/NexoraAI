"use client";

import { useEffect, useId, useState } from "react";
import { Tag } from "@/components/tag";
import { api, isAbort } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import type { Goal, PlanPreview } from "@/lib/api/types";
import { figuresFor } from "@/lib/figures-for";
import { formatAmount, formatProbability } from "@/lib/format";
import { sameGoal } from "@/lib/goal-form";
import { usePlan } from "@/lib/plan-context";
import styles from "../dashboard.module.css";

/** Wait this long after the last change before asking the engine. */
const DEBOUNCE_MS = 400;

type Field = "monthly_saving" | "years" | "current_savings" | "target_amount";
type Draft = Pick<Goal, Field>;
type Result = { key: string; data: PlanPreview | null; error: ApiError | null };

/** Slider ranges around the person's own plan. They only bound the controls. */
function ranges(goal: Goal): Record<Field, { min: number; max: number; step: number }> {
  const roundUp = (value: number, step: number) => Math.ceil(value / step) * step;
  return {
    monthly_saving: { min: 0, max: roundUp(Math.max(10_000, goal.monthly_saving * 3), 500), step: 100 },
    years: { min: 1, max: 50, step: 1 },
    current_savings: { min: 0, max: roundUp(Math.max(500_000, goal.current_savings * 3), 10_000), step: 1_000 },
    target_amount: {
      min: 10_000,
      max: roundUp(Math.max(500_000, goal.target_amount * 2.5), 10_000),
      step: 10_000,
    },
  };
}

const LABELS: Record<Field, { label: string; unit: string }> = {
  monthly_saving: { label: "Monthly contribution", unit: "AED a month" },
  years: { label: "Time horizon", unit: "years" },
  current_savings: { label: "Savings today", unit: "AED" },
  target_amount: { label: "Goal, today's money", unit: "AED" },
};
const ORDER: Field[] = ["monthly_saving", "years", "current_savings", "target_amount"];

/**
 * "Try a change": move the plan's inputs and the Python engine answers for the changed plan
 * (POST /plan/preview), side by side with the person's own plan. The browser computes
 * nothing: both columns are the engine's figures, each for the goal it was returned for.
 * "Use this as my plan" makes the change the plan for this tab.
 */
export function WhatIfChapter({ id, goal, base }: { id: string; goal: Goal; base: PlanPreview | null }) {
  const plan = usePlan();
  const [draft, setDraft] = useState<Draft>({
    monthly_saving: goal.monthly_saving,
    years: goal.years,
    current_savings: goal.current_savings,
    target_amount: goal.target_amount,
  });
  const [result, setResult] = useState<Result | null>(null);
  const bounds = ranges(goal);
  const changedGoal: Goal = { ...goal, ...draft };
  const changed = !sameGoal(changedGoal, goal);
  const key = JSON.stringify(changedGoal);

  useEffect(() => {
    if (!changed) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      api
        .previewPlan(JSON.parse(key) as Goal, controller.signal)
        .then((data) => setResult({ key, data, error: null }))
        .catch((error: unknown) => {
          if (isAbort(error) || controller.signal.aborted) return;
          setResult({ key, data: null, error: error instanceof ApiError ? error : new ApiError("bad_response", null) });
        });
    }, DEBOUNCE_MS);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [key, changed]);

  const current = result && result.key === key ? result : null;
  const loading = changed && !current;
  const answer = current?.data ?? null;
  const answeredFor = answer ? figuresFor(answer.goal, changedGoal) : null;
  const usable = answer && answeredFor === "your-goal" ? answer : null;
  const baseUsable = base && figuresFor(base.goal, goal) === "your-goal" ? base : null;

  const set = (field: Field, value: number) => {
    const { min, max } = bounds[field];
    const clean = Number.isFinite(value) ? Math.min(max, Math.max(min, field === "years" ? Math.round(value) : value)) : min;
    setDraft((previous) => ({ ...previous, [field]: clean }));
  };

  const reset = () =>
    setDraft({
      monthly_saving: goal.monthly_saving,
      years: goal.years,
      current_savings: goal.current_savings,
      target_amount: goal.target_amount,
    });

  return (
    <section id={id} className={styles.chapter} aria-labelledby={`${id}-title`}>
      <div className={styles.chapterHead}>
        <h2 id={`${id}-title`}>Try a change</h2>
        <p className={styles.scope}>Amounts in AED</p>
      </div>
      <p className={styles.whatIfLead}>
        Move a control and the Nexora engine estimates the changed plan beside yours. Nothing changes
        until you choose to use it.
      </p>

      <div className={styles.whatIf}>
        <div className={styles.whatIfControls}>
          {ORDER.map((field) => (
            <Control
              key={field}
              field={field}
              value={draft[field]}
              own={goal[field]}
              bounds={bounds[field]}
              onChange={(value) => set(field, value)}
            />
          ))}
          <div className={styles.whatIfActions}>
            <button type="button" className={styles.textButton} onClick={reset} disabled={!changed}>
              Back to my plan
            </button>
          </div>
        </div>

        <div className={styles.whatIfResults}>
          <table className={styles.compareTable}>
            <caption className="visually-hidden">Your plan and the changed plan, as the engine returned them</caption>
            <thead>
              <tr>
                <th scope="col">
                  <span className="visually-hidden">Figure</span>
                </th>
                <th scope="col">Your plan</th>
                <th scope="col">This change</th>
              </tr>
            </thead>
            <tbody>
              <Row
                label="Chance of reaching the goal, today's money"
                own={baseUsable ? formatProbability(baseUsable.p_goal_real) : null}
                next={usable ? formatProbability(usable.p_goal_real) : null}
                ownBar={baseUsable?.p_goal_real}
                nextBar={usable?.p_goal_real}
                changed={changed}
              />
              <Row
                label="Chance before inflation"
                own={baseUsable ? formatProbability(baseUsable.p_goal_nominal) : null}
                next={usable ? formatProbability(usable.p_goal_nominal) : null}
                changed={changed}
              />
              <Row
                label="Value at the horizon, today's money"
                own={baseUsable ? formatAmount(baseUsable.real_value) : null}
                next={usable ? formatAmount(usable.real_value) : null}
                changed={changed}
              />
              <Row
                label="Monthly contribution the goal needs"
                own={baseUsable ? formatAmount(baseUsable.required_monthly_saving) : null}
                next={usable ? formatAmount(usable.required_monthly_saving) : null}
                changed={changed}
              />
            </tbody>
          </table>

          <p className={styles.whatIfStatus} role="status" aria-live="polite">
            {!changed
              ? "Move a control to see the engine's estimate for a different plan."
              : loading
                ? "Asking the engine…"
                : current?.error
                  ? (current.error.serverDetail ?? current.error.message)
                  : answeredFor === "example-goal"
                    ? "Mock mode only has figures for the example goal, so it cannot estimate a change. Connect the Python API to try changes."
                    : usable
                      ? `Estimated by the engine for ${formatAmount(draft.monthly_saving)} a month over ${draft.years} years.`
                      : ""}
          </p>

          <div className={styles.whatIfActions}>
            <Tag kind="model">Engine output</Tag>
            <button
              type="button"
              className={styles.secondaryButton}
              disabled={!usable}
              onClick={() => plan.setGoal(changedGoal)}
            >
              Use this as my plan
            </button>
          </div>
          {plan.runId && usable ? (
            <p className={styles.whatIfNote}>
              Your analysis ran on your current plan. To have the agents review a changed plan, start a new
              analysis from Setup.
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}

function Control({
  field,
  value,
  own,
  bounds,
  onChange,
}: {
  field: Field;
  value: number;
  own: number;
  bounds: { min: number; max: number; step: number };
  onChange: (value: number) => void;
}) {
  const uid = useId();
  const { label, unit } = LABELS[field];
  const shown = field === "years" ? `${value} years` : `${formatAmount(value)} ${unit}`;
  return (
    <div className={styles.control} data-changed={value !== own ? "" : undefined}>
      <div className={styles.controlHead}>
        <label htmlFor={`${uid}-range`} className={styles.controlLabel}>
          {label}
        </label>
        <input
          id={`${uid}-number`}
          className={`${styles.controlNumber} num`}
          type="number"
          inputMode="numeric"
          min={bounds.min}
          max={bounds.max}
          step={bounds.step}
          value={value}
          aria-label={`${label}, ${unit}`}
          onChange={(event) => onChange(event.target.valueAsNumber)}
        />
      </div>
      <input
        id={`${uid}-range`}
        className={styles.range}
        type="range"
        min={bounds.min}
        max={bounds.max}
        step={bounds.step}
        value={Math.min(bounds.max, Math.max(bounds.min, value))}
        aria-valuetext={shown}
        style={{ "--fill": `${((value - bounds.min) / (bounds.max - bounds.min)) * 100}%` } as React.CSSProperties}
        onChange={(event) => onChange(event.target.valueAsNumber)}
      />
      <p className={styles.controlOwn}>
        Your plan: <span className="num">{field === "years" ? `${own} years` : formatAmount(own)}</span>
      </p>
    </div>
  );
}

function Row({
  label,
  own,
  next,
  ownBar,
  nextBar,
  changed,
}: {
  label: string;
  own: string | null;
  next: string | null;
  ownBar?: number;
  nextBar?: number;
  changed: boolean;
}) {
  return (
    <tr>
      <th scope="row">{label}</th>
      <td className="num">
        {own ?? <span className={styles.pending}>Not returned yet</span>}
        {ownBar !== undefined ? <span className={styles.compareBar} style={{ transform: `scaleX(${ownBar})` }} aria-hidden="true" /> : null}
      </td>
      <td className="num" data-next="">
        {changed ? (next ?? <span className={styles.pending}>…</span>) : <span className={styles.pending}>Same as your plan</span>}
        {changed && nextBar !== undefined ? (
          <span className={`${styles.compareBar} ${styles.compareBarNext}`} style={{ transform: `scaleX(${nextBar})` }} aria-hidden="true" />
        ) : null}
      </td>
    </tr>
  );
}
