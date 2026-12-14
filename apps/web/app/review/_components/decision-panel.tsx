"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Tag } from "@/components/tag";
import { api } from "@/lib/api/client";
import { USE_MOCKS } from "@/lib/api/mode";
import { ApiError } from "@/lib/api/errors";
import type { RunState } from "@/lib/api/types";
import { formatUtc } from "@/lib/format";
import { STAGE_LABEL } from "@/lib/stages";
import styles from "../review.module.css";

/** One revision per run (RunState.revision_count, MAX_REVISIONS in the API schema). */
const MAX_REVISIONS = 1;
const NOTE_LIMIT = 2000;

type Decision = "approve" | "changes";
type Phase =
  | { kind: "idle" }
  | { kind: "confirm"; decision: Decision }
  | { kind: "sending"; decision: Decision }
  | { kind: "error"; decision: Decision; error: ApiError }
  | { kind: "sent"; decision: Decision };

const COPY: Record<Decision, { action: string; confirm: string; consequence: string }> = {
  approve: {
    action: "Approve the plan",
    confirm: "Confirm approval",
    consequence: "The final report is written and the analysis ends. Nothing is invested or traded.",
  },
  changes: {
    action: "Request changes",
    confirm: "Confirm request",
    consequence:
      "Risk, portfolio and the critic check the same goal again once. Your note is saved but does not change the figures. This uses the run's one revision.",
  },
};

/**
 * The decision. Approve and Request changes are offered only when the API says the run is
 * waiting for review AND its validation passed (both shown as conditions); Request changes
 * also needs the revision to be unused. Each action asks for confirmation first. The API has
 * the last word: a refusal (409) is shown in its own words.
 */
export function DecisionPanel({ run, onDecided }: { run: RunState; onDecided: (run: RunState) => void }) {
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [note, setNote] = useState("");
  const confirmRef = useRef<HTMLParagraphElement>(null);
  const resultRef = useRef<HTMLParagraphElement>(null);

  const waiting = run.stage === "awaiting_approval";
  const validated = run.validation_report?.passed === true;
  const canDecide = waiting && validated;
  const revisionLeft = run.revision_count < MAX_REVISIONS;

  useEffect(() => {
    if (phase.kind === "confirm") confirmRef.current?.focus();
    if (phase.kind === "sent" || phase.kind === "error") resultRef.current?.focus();
  }, [phase.kind]);

  async function send(decision: Decision) {
    setPhase({ kind: "sending", decision });
    try {
      const next = await api.postDecision(run.run_id, { decision, note: note.trim() });
      setNote("");
      setPhase({ kind: "sent", decision });
      onDecided(next);
    } catch (error) {
      const apiError = error instanceof ApiError ? error : new ApiError("bad_response", null);
      setPhase({ kind: "error", decision, error: apiError });
    }
  }

  const sending = phase.kind === "sending";

  if (run.stage === "completed" && run.approval) {
    return (
      <section className={styles.decision} aria-labelledby="decision-title">
        <h2 id="decision-title" className={styles.decisionTitle}>
          Your decision
        </h2>
        <p className={styles.decided} ref={resultRef} tabIndex={-1} role="status">
          <span className={styles.decidedMark} aria-hidden="true" />
          Approved{run.approval.decided_at ? ` on ${formatUtc(run.approval.decided_at)}` : ""}.
        </p>
        {run.approval.note ? <blockquote className={styles.noteQuote}>{run.approval.note}</blockquote> : null}
        <p className={styles.muted}>The final report is written. Nothing was invested or traded.</p>
        <div className={styles.decisionLinks}>
          <Link href="/report" className={styles.primaryLink}>
            Read the report <span aria-hidden="true">→</span>
          </Link>
          <Link href="/dashboard" className={styles.secondaryLink}>
            Open the plan
          </Link>
          <Link href="/analysis" className={styles.secondaryLink}>
            Back to the analysis
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className={styles.decision} aria-labelledby="decision-title">
      <h2 id="decision-title" className={styles.decisionTitle}>
        Your decision
      </h2>

      <ul className={styles.conditions} aria-label="When you can decide">
        <li data-met={waiting ? "" : undefined}>
          <span className={styles.conditionMark} aria-hidden="true" />
          <span>
            <strong>Waiting for your review</strong>
            <span className={styles.conditionNow}>
              Status from the API: {STAGE_LABEL[run.stage]}
              <span className="visually-hidden">{waiting ? ", condition met" : ", not met yet"}</span>
            </span>
          </span>
        </li>
        <li data-met={validated ? "" : undefined}>
          <span className={styles.conditionMark} aria-hidden="true" />
          <span>
            <strong>Validation passed</strong>
            <span className={styles.conditionNow}>
              {run.validation_report
                ? run.validation_report.passed
                  ? "The critic passed the plan"
                  : "The critic did not pass the plan"
                : "No validation report yet"}
              <span className="visually-hidden">{validated ? ", condition met" : ", not met"}</span>
            </span>
          </span>
        </li>
        <li data-met={revisionLeft ? "" : undefined}>
          <span className={styles.conditionMark} aria-hidden="true" />
          <span>
            <strong>
              Revisions used: <span className="num">{run.revision_count}</span> of{" "}
              <span className="num">{MAX_REVISIONS}</span>
            </strong>
            <span className="visually-hidden">{revisionLeft ? ", one revision left" : ", none left"}</span>
            <span className={styles.conditionNow}>
              {revisionLeft ? "You can ask for changes once." : "Changes can no longer be requested."}
            </span>
          </span>
        </li>
      </ul>

      {USE_MOCKS ? (
        <p className={styles.note}>
          <Tag kind="provisional">Mock run</Tag> Mock runs return no agent outputs and no validation,
          so a decision cannot be made in mock mode.
        </p>
      ) : null}

      <div className={styles.field}>
        <label htmlFor="decision-note" className={styles.label}>
          Note <span className={styles.optional}>Optional</span>
        </label>
        <p id="decision-note-help" className={styles.help}>
          Saved with your decision. A note does not change the figures: to change them, edit your goal and start a new analysis.
        </p>
        <textarea
          id="decision-note"
          className={styles.textarea}
          rows={3}
          maxLength={NOTE_LIMIT}
          value={note}
          disabled={!canDecide || sending}
          aria-describedby="decision-note-help decision-note-count"
          onChange={(event) => setNote(event.target.value)}
        />
        <p id="decision-note-count" className={styles.count}>
          <span className="num">{note.length}</span> of <span className="num">{NOTE_LIMIT}</span>{" "}
          characters
        </p>
      </div>

      {phase.kind === "confirm" ? (
        <div className={styles.confirm}>
          <p ref={confirmRef} tabIndex={-1} className={styles.confirmText}>
            <strong>{COPY[phase.decision].action}?</strong> {COPY[phase.decision].consequence}
          </p>
          <div className={styles.actions}>
            <button
              type="button"
              className={phase.decision === "approve" ? styles.primaryButton : styles.secondaryButton}
              onClick={() => void send(phase.decision)}
            >
              {COPY[phase.decision].confirm}
            </button>
            <button type="button" className={styles.textButton} onClick={() => setPhase({ kind: "idle" })}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className={styles.actions}>
          <button
            type="button"
            className={styles.primaryButton}
            disabled={!canDecide || sending}
            aria-busy={sending && phase.decision === "approve" ? true : undefined}
            onClick={() => setPhase({ kind: "confirm", decision: "approve" })}
          >
            {sending && phase.decision === "approve" ? "Approving…" : COPY.approve.action}
          </button>
          <button
            type="button"
            className={styles.secondaryButton}
            disabled={!canDecide || !revisionLeft || sending}
            aria-busy={sending && phase.decision === "changes" ? true : undefined}
            onClick={() => setPhase({ kind: "confirm", decision: "changes" })}
          >
            {sending && phase.decision === "changes" ? "Sending…" : COPY.changes.action}
          </button>
        </div>
      )}

      <p className={styles.help}>
        Want a different amount, timeframe, saving or risk level? <Link href="/setup">Edit your goal</Link> and start a
        new analysis.
      </p>

      {!canDecide ? (
        <p className={styles.help}>
          The buttons are available once both conditions above are met.
          {waiting ? null : " This page updates while the agents work."}
        </p>
      ) : null}

      {phase.kind === "error" ? (
        <p className={styles.error} role="alert" ref={resultRef} tabIndex={-1}>
          <Tag kind="alert">Not sent</Tag> {phase.error.serverDetail ?? phase.error.message}
        </p>
      ) : null}
      {phase.kind === "sent" && phase.decision === "changes" ? (
        <p className={styles.sent} role="status" ref={resultRef} tabIndex={-1}>
          Changes requested. Risk, portfolio and the critic ran again on the same goal.
        </p>
      ) : null}

      <p className={styles.small}>Decision support only. Not regulated financial advice.</p>
    </section>
  );
}
