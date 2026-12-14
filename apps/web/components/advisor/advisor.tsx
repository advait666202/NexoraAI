"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { OPEN_ADVISOR_EVENT } from "@/components/shell/control-sidebar";
import { api, isAbort, type AssistantProgress } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import type { AssistantMessage, AssistantReply, Goal } from "@/lib/api/types";
import { sameGoal } from "@/lib/goal-form";
import { usePlan } from "@/lib/plan-context";
import { AdvisorPanel } from "./advisor-panel";
import styles from "./advisor.module.css";

export interface AdvisorEntry {
  id: number;
  question: string;
  /** The goal the question was asked about. */
  goal: Goal | null;
  status: "pending" | "done" | "error";
  reply: AssistantReply | null;
  error: string | null;
}

const MAX_MESSAGES = 20;
const MAX_CHARS = 2000;

const PROGRESS: Record<AssistantProgress["stage"], string> = {
  routing: "Reading your question",
  answered: "Writing the answer",
};

/** The conversation so far, as the API takes it: oldest first, the new question last. */
function history(entries: AdvisorEntry[], question: string): AssistantMessage[] {
  const messages: AssistantMessage[] = [];
  for (const entry of entries) {
    if (entry.status !== "done" || !entry.reply) continue;
    messages.push({ role: "user", content: entry.question.slice(0, MAX_CHARS) });
    messages.push({ role: "assistant", content: entry.reply.text.slice(0, MAX_CHARS) });
  }
  messages.push({ role: "user", content: question.slice(0, MAX_CHARS) });
  return messages.slice(-MAX_MESSAGES);
}

/**
 * Ask Nexora: the launcher (bottom right on every page) and its panel. The conversation is
 * held in memory for this tab only, like the plan itself: nothing is written to storage.
 */
export function Advisor() {
  const plan = usePlan();
  const [open, setOpen] = useState(false);
  const [entries, setEntries] = useState<AdvisorEntry[]>([]);
  const [progress, setProgress] = useState(PROGRESS.routing);
  const [announcement, setAnnouncement] = useState("");
  const launcherRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);
  const controller = useRef<AbortController | null>(null);
  const nextId = useRef(1);

  const busy = entries.some((entry) => entry.status === "pending");

  useEffect(() => () => controller.current?.abort(), []);

  // Other controls (the control sidebar) open the panel through a window event.
  useEffect(() => {
    const openPanel = () => setOpen(true);
    window.addEventListener(OPEN_ADVISOR_EVENT, openPanel);
    return () => window.removeEventListener(OPEN_ADVISOR_EVENT, openPanel);
  }, []);

  useEffect(() => {
    if (!open && returnFocus.current) {
      returnFocus.current = false;
      launcherRef.current?.focus();
    }
  }, [open]);

  const close = useCallback(() => {
    returnFocus.current = true;
    setOpen(false);
  }, []);

  const send = useCallback(
    async (entry: AdvisorEntry, earlier: AdvisorEntry[]) => {
      controller.current?.abort();
      const abort = new AbortController();
      controller.current = abort;
      setProgress(PROGRESS.routing);
      setAnnouncement("Nexora is working on your question.");
      try {
        const reply = await api.sendAssistantMessage(
          {
            run_id: plan.runId,
            goal: entry.goal,
            goal_type: entry.goal?.goal_type ?? null,
            messages: history(earlier, entry.question),
          },
          { signal: abort.signal, onProgress: (step) => setProgress(PROGRESS[step.stage] ?? PROGRESS.routing) },
        );
        setEntries((all) => all.map((item) => (item.id === entry.id ? { ...item, status: "done", reply } : item)));
        setAnnouncement(`Nexora answered. ${reply.text.split("\n\n")[0]}`);
      } catch (error) {
        if (isAbort(error)) return;
        const message =
          error instanceof ApiError ? error.message : "Nexora could not answer just now. Try again in a moment.";
        setEntries((all) =>
          all.map((item) => (item.id === entry.id ? { ...item, status: "error", error: message } : item)),
        );
        setAnnouncement("");
      }
    },
    [plan.runId],
  );

  const ask = useCallback(
    (question: string) => {
      if (busy) return;
      const entry: AdvisorEntry = {
        id: nextId.current++,
        question,
        goal: plan.goal,
        status: "pending",
        reply: null,
        error: null,
      };
      const earlier = entries;
      setEntries([...earlier, entry]);
      void send(entry, earlier);
    },
    [plan.goal, busy, entries, send],
  );

  const retry = useCallback(
    (entry: AdvisorEntry) => {
      if (busy) return;
      const index = entries.findIndex((item) => item.id === entry.id);
      const pending: AdvisorEntry = { ...entry, status: "pending", error: null };
      setEntries(entries.map((item) => (item.id === entry.id ? pending : item)));
      void send(pending, entries.slice(0, index));
    },
    [busy, entries, send],
  );

  // Forgets the conversation and drops any answer still on its way.
  const clear = useCallback(() => {
    controller.current?.abort();
    setEntries([]);
    setAnnouncement("Chat cleared.");
  }, []);

  const isStale = useCallback(
    (entry: AdvisorEntry) => entry.goal !== null && plan.goal !== null && !sameGoal(entry.goal, plan.goal),
    [plan.goal],
  );

  return (
    <>
      <button
        ref={launcherRef}
        type="button"
        className={styles.launcher}
        aria-haspopup="dialog"
        aria-expanded={open}
        hidden={open}
        onClick={() => setOpen(true)}
      >
        <span className={styles.launcherMark} aria-hidden="true">
          <span />
          <span />
          <span />
        </span>
        Ask Nexora
      </button>
      {open ? (
        <AdvisorPanel
          goal={plan.goal}
          entries={entries}
          busy={busy}
          progress={progress}
          announcement={announcement}
          isStale={isStale}
          onAsk={ask}
          onRetry={retry}
          onClear={clear}
          onClose={close}
        />
      ) : null}
    </>
  );
}
