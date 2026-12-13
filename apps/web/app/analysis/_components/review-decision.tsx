"use client";

import { useState } from "react";
import { api } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import type { RunState } from "@/lib/api/types";
import styles from "../analysis.module.css";

type Decision = "approve" | "changes";

/**
 * Human review (tech stack section 1, step 9): the person approves the plan or asks for
 * changes, through POST /api/v1/runs/{run_id}/decision. The run shows the state the API
 * returns; nothing is assumed. Approving records a decision only: nothing is invested or traded.
 */
export function ReviewDecision({ run, onDecided }: { run: RunState; onDecided: (run: RunState) => void }) {
  const [note, setNote] = useState("");
  const [sending, setSending] = useState<Decision | null>(null);
  const [error, setError] = useState<ApiError | null>(null);

  async function decide(decision: Decision) {
    setSending(decision);
    setError(null);
    try {
      onDecided(await api.postDecision(run.run_id, { decision, note: note.trim() }));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught : new ApiError("bad_response", null));
    } finally {
      setSending(null);
    }
  }

  return (
    <div className={styles.decision}>
      <label htmlFor="decision-note">Note for the record (optional)</label>
      <textarea
        id="decision-note"
        className={styles.noteInput}
        value={note}
        maxLength={2000}
        rows={3}
        disabled={sending !== null}
        onChange={(event) => setNote(event.target.value)}
      />
      <div className={styles.decisionActions}>
        <button
          type="button"
          className={styles.primaryButton}
          disabled={sending !== null}
          onClick={() => decide("approve")}
        >
          {sending === "approve" ? "Approving…" : "Approve the plan"}
        </button>
        <button
          type="button"
          className={styles.secondaryButton}
          disabled={sending !== null}
          onClick={() => decide("changes")}
        >
          {sending === "changes" ? "Sending…" : "Ask for changes"}
        </button>
      </div>
      <div aria-live="polite">
        {error ? (
          <p className={styles.decisionError} role="alert">
            {error.message}
          </p>
        ) : null}
      </div>
    </div>
  );
}
