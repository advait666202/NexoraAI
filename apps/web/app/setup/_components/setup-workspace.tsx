"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { DotField } from "@/components/dots/dot-field";
import {
  goalTarget,
  goalTypeIcons,
  horizonSteps,
  positionBlocks,
  riskBands,
  stageIcons,
} from "@/components/dots/shapes";
import { api, isAbort } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import type { PlanPreview } from "@/lib/api/types";
import {
  EMPTY_GOAL_FORM,
  type GoalErrors,
  type GoalField,
  type GoalFormValues,
  goalToForm,
  validateGoal,
} from "@/lib/goal-form";
import { goalTypeCopy } from "@/lib/goal-types";
import { usePlan } from "@/lib/plan-context";
import { ScenarioSummary, type PreviewStatus } from "./scenario-summary";
import { StartAnalysis, type RunRequest } from "./start-analysis";
import { Assumptions, GoalStep, GoalTypeStep, HorizonStep, PositionStep, RiskStep } from "./wizard-steps";
import styles from "../setup.module.css";

/** Wait this long after the last change before asking for a new preview. */
const PREVIEW_DEBOUNCE_MS = 450;

const FIELD_ORDER: GoalField[] = [
  "goal_type",
  "target_amount",
  "years",
  "current_savings",
  "monthly_saving",
  "risk_comfort",
  "exclusions",
];

type Copy = ReturnType<typeof goalTypeCopy>;

/**
 * One question per step (the estimator pattern), then a review step. The goal type comes
 * first, and the later questions use its wording.
 */
const STEPS: { question: (copy: Copy) => string; fields: GoalField[] }[] = [
  { question: () => "What are you planning for?", fields: ["goal_type"] },
  { question: (copy) => copy.amountQuestion, fields: ["target_amount"] },
  { question: (copy) => copy.horizonQuestion, fields: ["years"] },
  { question: (copy) => copy.positionQuestion, fields: ["current_savings", "monthly_saving"] },
  { question: () => "How much rise and fall can you accept?", fields: ["risk_comfort", "exclusions"] },
  { question: () => "Review your plan", fields: FIELD_ORDER },
];
const REVIEW = STEPS.length - 1;

function toServerErrors(error: unknown): GoalErrors {
  if (!(error instanceof ApiError)) return {};
  const known = new Set<string>(FIELD_ORDER);
  return Object.fromEntries(
    error.fieldProblems.filter((p) => known.has(p.field)).map((p) => [p.field, p.message]),
  ) as GoalErrors;
}

/**
 * Setup as a focused wizard (interactive direction 2.3, design-spec 7.1). Validation checks
 * shape only; every figure on the review step comes from POST /plan/preview.
 */
export function SetupWorkspace() {
  const plan = usePlan();
  // Coming back to edit a goal (for example from the Dashboard's "Edit your goal"): start from
  // that goal on the review step, where every input has its own Edit button.
  const [step, setStep] = useState(() => (plan.goal ? REVIEW : 0));
  /** Forward slides new content in from the right; Back from the left (choreograph skill). */
  const [direction, setDirection] = useState<"forward" | "back">("forward");
  const [values, setValues] = useState<GoalFormValues>(() =>
    plan.goal ? goalToForm(plan.goal) : EMPTY_GOAL_FORM,
  );
  const [touched, setTouched] = useState<Partial<Record<GoalField, boolean>>>({});
  const [serverErrors, setServerErrors] = useState<GoalErrors>({});

  const [preview, setPreview] = useState<PlanPreview | null>(null);
  const [previewStatus, setPreviewStatus] = useState<PreviewStatus>("idle");
  const [previewError, setPreviewError] = useState<ApiError | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const [run, setRun] = useState<RunRequest>({ state: "idle" });
  const formRef = useRef<HTMLFormElement>(null);
  const questionRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);
  const retryNow = useRef(false);
  const { setGoal: setPlanGoal, setRunId: setPlanRunId } = plan;

  function retryPreview() {
    retryNow.current = true;
    setPreviewStatus("loading");
    setRetryCount((count) => count + 1);
  }

  const { goal, errors } = useMemo(() => validateGoal(values), [values]);
  const goalKey = goal ? JSON.stringify(goal) : null;

  // Live preview once the goal is complete: debounce, cancel in flight, newest answer wins.
  useEffect(() => {
    if (!goalKey) return;
    const goalForRequest = JSON.parse(goalKey);
    const controller = new AbortController();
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

  // Move focus to the new question so keyboard and screen-reader users land on it.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    questionRef.current?.focus();
  }, [step]);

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
    const message = serverErrors[field] ?? (touched[field] && errors[field]);
    if (message) visibleErrors[field] = message;
  }

  function focusFirstError(fields: GoalField[]) {
    const first = fields.find((field) => errors[field] || serverErrors[field]);
    if (first) formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
    return Boolean(first);
  }

  function next() {
    const fields = STEPS[step].fields;
    setTouched((current) => ({ ...current, ...Object.fromEntries(fields.map((f) => [f, true])) }));
    if (focusFirstError(fields)) return;
    setDirection("forward");
    setStep((current) => Math.min(REVIEW, current + 1));
  }

  async function startAnalysis() {
    setTouched(Object.fromEntries(FIELD_ORDER.map((f) => [f, true])));
    if (!goal) {
      const first = STEPS.findIndex((s, i) => i < REVIEW && s.fields.some((f) => errors[f]));
      if (first >= 0) {
        setDirection("back");
        setStep(first);
      }
      return;
    }
    setRun({ state: "submitting" });
    try {
      const result = await api.startRun(goal);
      // design-spec 7.1: show the state the API returns, never an assumed one.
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

  const fieldProps = {
    values,
    errors: visibleErrors,
    onChange: update,
    onBlur: (field: GoalField) => setTouched((current) => ({ ...current, [field]: true })),
  };

  const copy = goalTypeCopy(values.goal_type);
  const shapes = [
    values.goal_type ? goalTypeIcons[values.goal_type] : goalTarget,
    goalTarget,
    horizonSteps,
    positionBlocks,
    riskBands(values.risk_comfort),
    stageIcons.portfolio,
  ];
  const shapeKeys = [
    `type-${values.goal_type || "none"}`,
    "goal",
    "horizon",
    "position",
    `risk-${values.risk_comfort || "none"}`,
    "review",
  ];

  return (
    <div className={styles.wizard}>
      <div className={styles.wizardBar}>
        <button
          type="button"
          className={styles.textButton}
          onClick={() => {
            setDirection("back");
            setStep((current) => Math.max(0, current - 1));
          }}
          disabled={step === 0}
        >
          <span aria-hidden="true">←</span> Back
        </button>
        <div
          className={styles.progress}
          role="progressbar"
          aria-label="Setup progress"
          aria-valuemin={1}
          aria-valuemax={STEPS.length}
          aria-valuenow={step + 1}
          aria-valuetext={`Step ${step + 1} of ${STEPS.length}`}
        >
          <span style={{ transform: `scaleX(${(step + 1) / STEPS.length})` }} />
        </div>
        <Link href="/" className={styles.textButton}>
          <span aria-hidden="true">×</span> Exit
        </Link>
      </div>

      <form
        id="goal-form"
        ref={formRef}
        className={styles.wizardForm}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (step < REVIEW) next();
          else void startAnalysis();
        }}
      >
        <div className={styles.stepVisual}>
          <DotField shape={shapes[step]} shapeKey={shapeKeys[step]} cell={8} intro="converge" interactive />
        </div>
        <div key={step} className={styles.stepBody} data-dir={direction}>
          <p className={styles.stepLabel}>
            Set up your goal <span className="num">{step + 1}/{STEPS.length}</span>
          </p>
          <h1 ref={questionRef} tabIndex={-1} className={styles.question}>
            {STEPS[step].question(copy)}
          </h1>

          {step === 0 ? <GoalTypeStep {...fieldProps} /> : null}
          {step === 1 ? <GoalStep {...fieldProps} /> : null}
          {step === 2 ? <HorizonStep {...fieldProps} /> : null}
          {step === 3 ? <PositionStep {...fieldProps} /> : null}
          {step === 4 ? <RiskStep {...fieldProps} /> : null}

          {step < REVIEW ? (
            <div className={styles.stepActions}>
              <button type="submit" className={styles.primaryButton}>
                Continue <span aria-hidden="true">→</span>
              </button>
            </div>
          ) : (
            <div className={styles.review}>
              <ScenarioSummary
                values={values}
                preview={preview}
                status={previewStatus}
                error={previewError}
                currentGoal={goal}
                onRetry={retryPreview}
                fieldErrors={visibleErrors}
                onEdit={(field) => {
                  setDirection("back");
                  setStep(STEPS.findIndex((s, i) => i < REVIEW && s.fields.includes(field)));
                }}
              />
              <Assumptions assumptions={preview?.assumptions ?? null} />
              <StartAnalysis formId="goal-form" run={run} canStart={goal !== null} />
            </div>
          )}
        </div>
      </form>

      <p className={styles.wizardNote}>
        <strong>Note:</strong> The preview is a quick calculation by the Nexora engine. Starting the
        analysis never invests or trades.
      </p>
    </div>
  );
}
