"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { api, isAbort } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import { usePlan } from "@/lib/plan-context";
import type { PlanPreview } from "@/lib/api/provisional";
import {
  EMPTY_GOAL_FORM,
  type GoalErrors,
  type GoalField,
  type GoalFormValues,
  validateGoal,
} from "@/lib/goal-form";
import { GoalForm } from "./goal-form";
import { ScenarioSummary, type PreviewStatus } from "./scenario-summary";
import { StartAnalysis, type RunRequest } from "./start-analysis";
import styles from "../setup.module.css";

/** Wait this long after the last keystroke before asking for a new preview. */
const PREVIEW_DEBOUNCE_MS = 450;

const FIELD_ORDER: GoalField[] = [
  "target_amount",
  "years",
  "current_savings",
  "monthly_saving",
  "risk_comfort",
  "exclusions",
];

function toServerErrors(error: unknown): GoalErrors {
  if (!(error instanceof ApiError)) return {};
  const known = new Set<string>(FIELD_ORDER);
  return Object.fromEntries(
    error.fieldProblems.filter((p) => known.has(p.field)).map((p) => [p.field, p.message]),
  ) as GoalErrors;
}

export function SetupWorkspace() {
  const [values, setValues] = useState<GoalFormValues>(EMPTY_GOAL_FORM);
  const [touched, setTouched] = useState<Partial<Record<GoalField, boolean>>>({});
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [serverErrors, setServerErrors] = useState<GoalErrors>({});

  const [preview, setPreview] = useState<PlanPreview | null>(null);
  const [previewStatus, setPreviewStatus] = useState<PreviewStatus>("idle");
  const [previewError, setPreviewError] = useState<ApiError | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const [run, setRun] = useState<RunRequest>({ state: "idle" });
  const formRef = useRef<HTMLFormElement>(null);
  const { setGoal: setPlanGoal, setRunId: setPlanRunId } = usePlan();
  const retryNow = useRef(false);

  function retryPreview() {
    retryNow.current = true;
    setPreviewStatus("loading");
    setRetryCount((count) => count + 1);
  }

  const { goal, errors } = useMemo(() => validateGoal(values), [values]);
  const goalKey = goal ? JSON.stringify(goal) : null;

  // Live preview: debounce, cancel anything in flight, never let an old answer win.
  useEffect(() => {
    if (!goalKey) return;
    const goalForRequest = JSON.parse(goalKey);
    const controller = new AbortController();
    // An explicit "Try again" answers at once; typing waits for a pause.
    const delay = retryNow.current ? 0 : PREVIEW_DEBOUNCE_MS;
    retryNow.current = false;
    const timer = setTimeout(() => {
      setPreviewStatus("loading");
      api
        .previewPlan(goalForRequest, controller.signal)
        .then((result) => {
          setPreview(result);
          setPlanGoal(goalForRequest); // The Dashboard reads the goal the API last answered for.
          setPreviewError(null);
          setPreviewStatus("ready");
        })
        .catch((error: unknown) => {
          if (isAbort(error) || controller.signal.aborted) return;
          const apiError = error instanceof ApiError ? error : new ApiError("bad_response", null);
          setPreviewError(apiError);
          setPreviewStatus("error");
          setServerErrors((current) => ({ ...current, ...toServerErrors(apiError) }));
        });
    }, delay);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [goalKey, retryCount, setPlanGoal]);

  function update(field: GoalField, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setServerErrors((current) => {
      if (!(field in current)) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
    if (run.state === "started" || run.state === "error") setRun({ state: "idle" });
  }

  const visibleErrors: GoalErrors = {};
  for (const field of FIELD_ORDER) {
    const message = serverErrors[field] ?? ((touched[field] || submitAttempted) && errors[field]);
    if (message) visibleErrors[field] = message;
  }

  async function startAnalysis() {
    setSubmitAttempted(true);
    if (!goal) {
      const first = FIELD_ORDER.find((field) => errors[field]);
      if (first) formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    setRun({ state: "submitting" });
    try {
      const result = await api.startRun(goal);
      // design.md 7.1: show the state the API returns, never an assumed one.
      const stage = await api
        .getRun(result.run_id)
        .then((state) => state.stage)
        .catch(() => null);
      setRun({ state: "started", runId: result.run_id, stage });
      setPlanGoal(goal);
      setPlanRunId(result.run_id);
    } catch (error) {
      const apiError = error instanceof ApiError ? error : new ApiError("bad_response", null);
      setServerErrors((current) => ({ ...current, ...toServerErrors(apiError) }));
      setRun({ state: "error", error: apiError });
    }
  }

  return (
    <div className={styles.workspace}>
      <div className={styles.formArea}>
        <GoalForm
          ref={formRef}
          values={values}
          errors={visibleErrors}
          assumptions={preview?.assumptions ?? null}
          onChange={update}
          onBlur={(field) => setTouched((current) => ({ ...current, [field]: true }))}
          onSubmit={startAnalysis}
        />
      </div>

      <aside className={styles.summaryArea} aria-labelledby="summary-heading">
        <ScenarioSummary
          values={values}
          preview={preview}
          status={previewStatus}
          error={previewError}
          currentGoal={goal}
          onRetry={retryPreview}
        />
      </aside>

      <div className={styles.actionArea}>
        <StartAnalysis formId="goal-form" run={run} canStart={goal !== null} />
      </div>
    </div>
  );
}
