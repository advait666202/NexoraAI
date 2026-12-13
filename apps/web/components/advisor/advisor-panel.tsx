"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { DotField } from "@/components/dots/dot-field";
import { createAdvisorOrb } from "@/components/dots/shapes";
import { Tag } from "@/components/tag";
import { GOAL_TYPE_SUGGESTIONS, TOPIC_SUGGESTIONS } from "@/lib/advisor-suggestions";
import { USE_MOCKS } from "@/lib/api/mode";
import type { Goal } from "@/lib/api/types";
import { GOAL_TYPES } from "@/lib/goal-types";
import { useMotionPaused, prefersReducedMotion } from "@/lib/motion-pref";
import { AdvisorReply } from "./advisor-reply";
import type { AdvisorEntry } from "./advisor";
import styles from "./advisor.module.css";

const DISCLAIMER = "Decision support only. Not regulated financial advice.";
const MAX_CHARS = 2000;

interface AdvisorPanelProps {
  goal: Goal | null;
  entries: AdvisorEntry[];
  busy: boolean;
  progress: string;
  announcement: string;
  isStale: (entry: AdvisorEntry) => boolean;
  onAsk: (question: string) => void;
  onRetry: (entry: AdvisorEntry) => void;
  onClose: () => void;
}

function Suggestions({ goal, onAsk, busy }: { goal: Goal; onAsk: (q: string) => void; busy: boolean }) {
  const typed = GOAL_TYPE_SUGGESTIONS[goal.goal_type];
  const groups = [{ topic: `For your ${GOAL_TYPES[goal.goal_type].label.toLowerCase()} goal`, questions: typed }, ...TOPIC_SUGGESTIONS];
  return (
    <div className={styles.groups}>
      {groups.map((group) => (
        <div key={group.topic} className={styles.group} role="group" aria-label={group.topic}>
          <p className={styles.groupTitle} aria-hidden="true">
            {group.topic}
          </p>
          <ul className={styles.questions}>
            {group.questions.map((question) => (
              <li key={question}>
                <button type="button" className={styles.question} onClick={() => onAsk(question)} disabled={busy}>
                  {question}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

/**
 * The Ask Nexora panel: a non-modal dialog. Focus moves to the question box when it opens,
 * Esc closes it, and the page behind stays usable. The orb in the header is the advisor's
 * state: a slow turn while idle, a faster swirl while an answer is on its way.
 */
export function AdvisorPanel({
  goal,
  entries,
  busy,
  progress,
  announcement,
  isStale,
  onAsk,
  onRetry,
  onClose,
}: AdvisorPanelProps) {
  const [orb] = useState(createAdvisorOrb);
  const [draft, setDraft] = useState("");
  const [needsGoal, setNeedsGoal] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const paused = useMotionPaused();

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    orb.setThinking(busy);
  }, [orb, busy]);

  // Keep the newest question and its answer in view.
  useEffect(() => {
    const body = bodyRef.current;
    if (!body || entries.length === 0) return;
    body.scrollTo({ top: body.scrollHeight, behavior: prefersReducedMotion() ? "auto" : "smooth" });
  }, [entries.length, busy]);

  const submit = (question: string) => {
    const text = question.trim();
    if (!text || busy) return;
    if (!goal) {
      setNeedsGoal(true);
      return;
    }
    onAsk(text);
    setDraft("");
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    submit(draft);
  };

  const onInputKey = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit(draft);
    }
  };

  const onPanelKey = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      onClose();
    }
  };

  return (
    <section
      id="advisor-panel"
      role="dialog"
      aria-modal="false"
      aria-labelledby="advisor-title"
      aria-describedby="advisor-lead"
      className={styles.panel}
      data-paused={paused ? "" : undefined}
      onKeyDown={onPanelKey}
    >
      <header className={styles.head}>
        <div className={styles.orb}>
          <DotField shape={orb.shape} shapeKey="advisor-orb" cell={2.6} intro="converge" introDuration={0.9} />
        </div>
        <div>
          <h2 id="advisor-title" className={styles.title}>
            Ask Nexora
          </h2>
          <p id="advisor-lead" className={styles.lead}>
            Answers about your goal, with figures from the Nexora engine and their evidence. Press Esc to close.
          </p>
        </div>
        <button type="button" className={styles.close} onClick={onClose}>
          Close<span className="visually-hidden"> Ask Nexora</span>
        </button>
      </header>

      <div ref={bodyRef} className={styles.body}>
        {USE_MOCKS ? (
          <p className={styles.note}>
            <Tag kind="provisional">Mock data</Tag>
            Mock mode only repeats the figures the preview returned. Answers and recommendations need the live API.
          </p>
        ) : null}

        {!goal ? (
          <div className={styles.intro}>
            <h3>Set up a goal first</h3>
            <p>
              Nexora answers questions about one goal, with figures the engine computes for it. Tell it what you are
              planning for, then ask here.
            </p>
            <p>
              <Link href="/setup" onClick={onClose}>
                Set up your goal
              </Link>
            </p>
          </div>
        ) : entries.length === 0 ? (
          <>
            <div className={styles.intro}>
              <h3>What would you like to know?</h3>
              <p>
                Ask about your chances, what you would need to save, or whether to invest now, phase in or wait. Nexora
                compares options and shows the trade-offs; it does not pick investments or place trades.
              </p>
            </div>
            <Suggestions goal={goal} onAsk={submit} busy={busy} />
          </>
        ) : (
          <>
            <ol className={styles.log} aria-label="Conversation">
              {entries.map((entry) => (
                <li key={entry.id} className={styles.entry}>
                  <p className={styles.asked}>
                    <span className={styles.who}>You asked</span>
                    {entry.question}
                  </p>
                  {entry.status === "pending" ? (
                    <p className={styles.thinking}>{progress}</p>
                  ) : entry.status === "error" ? (
                    <div className={styles.error} role="alert">
                      <p>{entry.error}</p>
                      <button type="button" className={styles.retry} onClick={() => onRetry(entry)} disabled={busy}>
                        Try again
                      </button>
                    </div>
                  ) : entry.reply ? (
                    <AdvisorReply reply={entry.reply} stale={isStale(entry)} onAsk={submit} busy={busy} />
                  ) : null}
                </li>
              ))}
            </ol>
            <details className={styles.more}>
              <summary>More questions to ask</summary>
              <Suggestions goal={goal} onAsk={submit} busy={busy} />
            </details>
          </>
        )}
      </div>

      <form className={styles.composer} onSubmit={onSubmit}>
        <label htmlFor="advisor-input" className="visually-hidden">
          Your question
        </label>
        <textarea
          id="advisor-input"
          ref={inputRef}
          className={styles.input}
          rows={1}
          maxLength={MAX_CHARS}
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value);
            setNeedsGoal(false);
          }}
          onKeyDown={onInputKey}
          placeholder="Ask about your goal or the data"
          aria-describedby={needsGoal ? "advisor-needs-goal" : undefined}
        />
        <button type="submit" className={styles.send} disabled={busy || draft.trim() === ""}>
          Ask
        </button>
        {needsGoal ? (
          <p id="advisor-needs-goal" className={styles.composerNote} role="alert">
            Set up a goal first, so the engine has figures to work with.
          </p>
        ) : null}
      </form>

      <p className={styles.disclaimer}>{DISCLAIMER}</p>

      <p className="visually-hidden" aria-live="polite">
        {announcement}
      </p>
    </section>
  );
}
