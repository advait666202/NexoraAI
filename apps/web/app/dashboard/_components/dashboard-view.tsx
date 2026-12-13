"use client";

import Link from "next/link";
import { Reveal } from "@/components/motion/reveal";
import { SplitWords } from "@/components/motion/split-words";
import { Tag } from "@/components/tag";
import { formatAmount } from "@/lib/format";
import { goalTypeCopy } from "@/lib/goal-types";
import { AssumptionsChapter } from "./assumptions-chapter";
import { ChapterNav, type Chapter } from "./chapter-nav";
import { GoalMismatch } from "./goal-mismatch";
import { OptionsChapter } from "./options-chapter";
import { OutcomeChapter } from "./outcome-chapter";
import { ProvenanceChapter } from "./provenance-chapter";
import { WhatIfChapter } from "./what-if-chapter";
import { useDashboardData } from "./use-dashboard-data";
import styles from "../dashboard.module.css";

const CHAPTERS: Chapter[] = [
  { id: "outcome", label: "Outcome against the goal" },
  { id: "what-if", label: "Try a change" },
  { id: "build", label: "How the estimate is built" },
  { id: "options", label: "Plan options" },
  { id: "assumptions", label: "Assumptions and freshness" },
];

/**
 * design.md 7.2: the goal and horizon first, then the outcome relative to the goal, the
 * probability and required contribution, the options, and the assumptions with their
 * provenance. Every figure comes from the API or the mock adapter.
 */
export function DashboardView() {
  const data = useDashboardData();
  const { goal, goalSource } = data;
  const { figuresFor } = data.preview;
  const figuresGoal = data.preview.data?.goal ?? null;

  if (!goal) {
    return (
      <div className={styles.page}>
        <header className={styles.pageHeader}>
          <h1>Your plan</h1>
        </header>
        <div className={styles.emptyState}>
          <p className={styles.emptyLead}>There is no plan to show yet.</p>
          <p className={styles.muted}>
            The dashboard shows the estimate for the goal you set up. Enter your savings goal first.
          </p>
          <Link href="/setup" className={styles.primaryLink}>
            Set up your goal
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <Reveal>
      <header className={styles.pageHeader}>
        <h1 data-reveal="words">
          <SplitWords text="Your plan" />
        </h1>
        <p className={styles.goalStatement} data-reveal="up" data-delay="0.12">
          {goalTypeCopy(goal.goal_type).statement} of{" "}
          <span className="num">{formatAmount(goal.target_amount)}</span>{" "}
          <span className={styles.unitWord}>AED</span> in <span className="num">{goal.years}</span>{" "}
          years
        </p>
        <p className={styles.purpose} data-reveal="up" data-delay="0.22">
          Starting with <span className="num">{formatAmount(goal.current_savings)}</span> and adding{" "}
          <span className="num">{formatAmount(goal.monthly_saving)}</span> a month. These are
          estimates for decision support, not a promise of any outcome.
        </p>
        {goalSource === "mock-example" ? (
          <p className={styles.sourceNote}>
            <Tag kind="provisional">Example scenario</Tag> Mock mode shows the base-case scenario
            until you <Link href="/setup">set up your own goal</Link>.
          </p>
        ) : null}
      </header>
      </Reveal>

      <div className={styles.layout}>
        <div className={styles.chapters}>
          {goalSource === "setup" && figuresGoal && figuresFor !== "your-goal" ? (
            <GoalMismatch
              yourGoal={goal}
              figuresGoal={figuresGoal}
              figuresFor={figuresFor}
              loading={data.preview.loading}
              error={data.preview.error}
              onRetry={data.retry}
            />
          ) : null}
          <OutcomeChapter id="outcome" goal={goal} preview={data.preview} onRetry={data.retry} />
          {/* Keyed on the goal: using a change as the plan starts the explorer from it. */}
          <WhatIfChapter key={JSON.stringify(goal)} id="what-if" goal={goal} base={data.preview.data} />
          <ProvenanceChapter id="build" goal={goal} preview={data.preview.data} figuresFor={figuresFor} />
          <OptionsChapter id="options" runId={data.runId} run={data.run} onRetry={data.retry} />
          <AssumptionsChapter id="assumptions" preview={data.preview} run={data.run.data} goal={goal} />
        </div>
        <ChapterNav chapters={CHAPTERS} />
      </div>
    </div>
  );
}
