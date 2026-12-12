"use client";

import type { ApiError } from "@/lib/api/errors";
import styles from "../setup.module.css";

export type RunRequest =
  | { state: "idle" }
  | { state: "submitting" }
  | { state: "started"; runId: string }
  | { state: "error"; error: ApiError };

/** Starts a full agent run (POST /api/v1/runs). It never approves, trades or invests. */
export function StartAnalysis({
  formId,
  run,
  canStart,
}: {
  formId: string;
  run: RunRequest;
  canStart: boolean;
}) {
  const submitting = run.state === "submitting";
  return (
    <div className={styles.action}>
      <button
        type="submit"
        form={formId}
        className={styles.primaryButton}
        disabled={submitting}
      >
        {submitting ? "Starting analysis…" : "Start analysis"}
      </button>
      <p className={styles.help}>
        {canStart
          ? "The agents gather evidence, test the plan and pause for your review. Nothing is ever traded."
          : "Fill in the goal amount, years and risk comfort to start."}
      </p>
      <div aria-live="polite" className={styles.runStatus}>
        {run.state === "started" && (
          <p className={styles.runStarted}>
            Analysis started. Run ID <span className="mono">{run.runId}</span>. The progress view
            is not part of this build yet.
          </p>
        )}
        {run.state === "error" && (
          <p className={styles.error} role="alert">
            {run.error.message}
          </p>
        )}
      </div>
    </div>
  );
}
