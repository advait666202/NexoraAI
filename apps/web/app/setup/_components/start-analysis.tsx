"use client";

import Link from "next/link";
import type { ApiError } from "@/lib/api/errors";
import type { Stage } from "@/lib/api/types";
import { STAGE_LABEL } from "@/lib/stages";
import styles from "../setup.module.css";

export type RunRequest =
  | { state: "idle" }
  | { state: "submitting" }
  /** The API accepted the run. `stage` is what GET /runs/{id} returned, or null if that read failed. */
  | { state: "started"; runId: string; stage: Stage | null }
  | { state: "error"; error: ApiError };

/**
 * design.md 6.8 action block: what is being asked, what changes, readiness, the control.
 * Starts a run (POST /api/v1/runs). It never approves, trades or invests.
 */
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
    <section className={styles.action} aria-labelledby="action-heading">
      <h2 id="action-heading" className={styles.sectionTitle}>
        Start the analysis
      </h2>
      <p className={styles.actionText}>
        The Nexora agents gather evidence, test this plan and pause for your review. Nothing is
        invested or traded, and you decide what happens next.
      </p>
      <p className={styles.readiness}>
        {canStart
          ? "Ready: your savings goal, time horizon and risk comfort are filled in."
          : "Not ready yet: fill in the savings goal, time horizon and risk comfort."}
      </p>
      <button type="submit" form={formId} className={styles.primaryButton} disabled={submitting}>
        {submitting ? "Starting analysis…" : "Start analysis"}
      </button>
      <div aria-live="polite" className={styles.runStatus}>
        {run.state === "started" && (
          <dl className={styles.runResult}>
            <div>
              <dt>Run status</dt>
              <dd>{run.stage ? STAGE_LABEL[run.stage] : "Started; status not available yet"}</dd>
            </div>
            <div>
              <dt>Run ID</dt>
              <dd className="mono">{run.runId}</dd>
            </div>
            <div>
              <dt>Next</dt>
              <dd>
                <Link href="/analysis">Follow the analysis</Link>
              </dd>
            </div>
          </dl>
        )}
        {run.state === "error" && (
          <p className={styles.error} role="alert">
            {run.error.kind === "not_found"
              ? "The agent analysis is not available on this server yet, so no run was started. The preview figures above come from the Python engine."
              : run.error.message}
          </p>
        )}
      </div>
    </section>
  );
}
