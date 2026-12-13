"use client";

import Link from "next/link";
import { Tag } from "@/components/tag";
import type { ApiError } from "@/lib/api/errors";
import type { Goal } from "@/lib/api/types";
import { formatAmount } from "@/lib/format";
import type { FiguresFor } from "@/lib/figures-for";
import { GOAL_TYPES } from "@/lib/goal-types";
import styles from "../dashboard.module.css";

const RISK_LABEL: Record<Goal["risk_comfort"], string> = {
  cautious: "Cautious",
  balanced: "Balanced",
  bold: "Bold",
};

interface GoalMismatchProps {
  /** The goal the person set up: the one in the page header. */
  yourGoal: Goal;
  /** The goal the API echoed with the figures on screen. */
  figuresGoal: Goal;
  figuresFor: Exclude<FiguresFor, "your-goal">;
  loading: boolean;
  error: ApiError | null;
  onRetry: () => void;
}

type Row = { key: keyof Goal; label: string; show: (goal: Goal) => React.ReactNode };

const ROWS: Row[] = [
  { key: "goal_type", label: "Planning for", show: (g) => GOAL_TYPES[g.goal_type].label },
  { key: "target_amount", label: "Savings goal", show: (g) => <span className="num">{formatAmount(g.target_amount)} AED</span> },
  { key: "years", label: "Time horizon", show: (g) => <span className="num">{g.years} years</span> },
  { key: "current_savings", label: "Current savings", show: (g) => <span className="num">{formatAmount(g.current_savings)} AED</span> },
  { key: "monthly_saving", label: "Monthly contribution", show: (g) => <span className="num">{formatAmount(g.monthly_saving)} AED</span> },
  { key: "risk_comfort", label: "Risk comfort", show: (g) => RISK_LABEL[g.risk_comfort] },
];

/**
 * Shown above the chapters whenever the figures on screen belong to a different goal from
 * the one in the header. It names both goals side by side and offers the way back to a
 * matching answer. It never computes a figure to fill the gap.
 */
export function GoalMismatch({ yourGoal, figuresGoal, figuresFor, loading, error, onRetry }: GoalMismatchProps) {
  const example = figuresFor === "example-goal";
  const otherName = example ? "Example goal" : "Earlier goal";

  let lead: React.ReactNode;
  if (example) {
    lead = (
      <>
        Mock mode only has figures for one example goal, the base case from the technical
        document. Every figure below belongs to that example goal, not to yours. With the live API,
        Nexora returns figures for your own goal.
      </>
    );
  } else if (loading) {
    lead = <>Nexora is asking for figures for your current goal. Until they arrive, every figure below belongs to your earlier goal.</>;
  } else if (error) {
    lead = <>Nexora could not get figures for your current goal. {error.message} Every figure below still belongs to your earlier goal.</>;
  } else {
    lead = <>The figures below were returned for different inputs from your current goal. Every figure below belongs to your earlier goal.</>;
  }

  return (
    <section className={styles.mismatch} aria-labelledby="mismatch-title" data-kind={figuresFor}>
      <div className={styles.mismatchHead}>
        <h2 id="mismatch-title" className={styles.mismatchTitle}>
          These figures are for a different goal
        </h2>
        <p className={styles.mismatchLead} aria-live="polite">
          {lead}
        </p>
      </div>

      <div className={styles.goalPair}>
        <GoalCard
          title="Your goal"
          tag={<Tag kind="input">User-provided</Tag>}
          note="The goal in the header. No figure on this page is for it yet."
          goal={yourGoal}
          other={figuresGoal}
        />
        <GoalCard
          title={otherName}
          tag={example ? <Tag kind="provisional">Mock data</Tag> : <Tag kind="stale">Out of date</Tag>}
          note="Every figure on this page is for this goal."
          goal={figuresGoal}
          other={yourGoal}
        />
      </div>

      <div className={styles.mismatchActions}>
        <Link href="/setup" className={styles.secondaryLink}>
          Edit your goal
        </Link>
        {example ? null : (
          <button type="button" className={styles.secondaryButton} onClick={onRetry} disabled={loading}>
            {loading ? "Asking…" : "Ask again"}
          </button>
        )}
      </div>
    </section>
  );
}

function GoalCard({
  title,
  tag,
  note,
  goal,
  other,
}: {
  title: string;
  tag: React.ReactNode;
  note: string;
  goal: Goal;
  other: Goal;
}) {
  const id = `goal-card-${title.toLowerCase().replace(/\s+/g, "-")}`;
  return (
    <div className={styles.goalCard} role="group" aria-labelledby={id}>
      <div className={styles.goalCardHead}>
        <h3 id={id}>{title}</h3>
        {tag}
      </div>
      <dl className={styles.goalCardList}>
        {ROWS.map((row) => {
          const differs = goal[row.key] !== other[row.key];
          return (
            <div key={row.key}>
              <dt>{row.label}</dt>
              <dd>
                {row.show(goal)}
                {differs ? <span className={styles.differs}>Differs</span> : null}
              </dd>
            </div>
          );
        })}
      </dl>
      <p className={styles.goalCardNote}>{note}</p>
    </div>
  );
}
