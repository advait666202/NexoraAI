"use client";

import Link from "next/link";
import { Tag } from "@/components/tag";
import type { ApiError } from "@/lib/api/errors";
import type { RunState, Stage, StrategyOption } from "@/lib/api/types";
import { formatAmount, formatProbability, formatRate } from "@/lib/format";
import { STAGE_LABEL } from "@/lib/stages";
import styles from "../dashboard.module.css";

/** Stages after which the portfolio step will not run again for this run. */
const FINISHED: Stage[] = ["awaiting_approval", "completed", "changes_requested", "failed"];

interface OptionsChapterProps {
  id: string;
  runId: string | null;
  run: { loading: boolean; data: RunState | null; error: ApiError | null };
  onRetry: () => void;
}

/**
 * design.md 6.6 and 7.2: options as neutral alternatives in an aligned table. Nothing is
 * labelled best or recommended unless the API says so, and it does not.
 */
export function OptionsChapter({ id, runId, run, onRetry }: OptionsChapterProps) {
  const candidates = run.data?.strategy_candidates ?? null;

  return (
    <section id={id} className={styles.chapter} aria-labelledby={`${id}-title`}>
      <div className={styles.chapterHead}>
        <h2 id={`${id}-title`}>Plan options</h2>
        <p className={styles.scope}>Amounts in AED</p>
      </div>

      {!runId ? (
        <div className={styles.stateBlock}>
          <p>
            Plan options come from the full analysis, not from the quick estimate. They appear here
            once the agents have built and tested them.
          </p>
          <Link href="/setup" className={styles.secondaryLink}>
            Start the analysis from Setup
          </Link>
        </div>
      ) : run.error && !run.data ? (
        <div className={styles.stateBlock} role="alert">
          <p>
            <Tag kind="alert">Run unavailable</Tag> {run.error.message}
          </p>
          <button type="button" className={styles.secondaryButton} onClick={onRetry}>
            Try again
          </button>
        </div>
      ) : run.loading && !run.data ? (
        <p className={styles.muted} role="status">
          Reading the analysis…
        </p>
      ) : !candidates && run.data && FINISHED.includes(run.data.stage) ? (
        <div className={styles.stateBlock}>
          <p>
            {run.data.stage === "failed"
              ? "The analysis stopped before any plan options were built."
              : "This analysis returned no plan options."}{" "}
            The analysis is at: <strong>{STAGE_LABEL[run.data.stage]}</strong>.
          </p>
          <Link href="/analysis#checks" className={styles.secondaryLink}>
            See what the checks found
          </Link>
          <p className={styles.muted}>
            Run ID <span className="mono">{runId}</span>
          </p>
        </div>
      ) : !candidates ? (
        <div className={styles.stateBlock}>
          <p>
            No options have been returned yet. The analysis is at:{" "}
            <strong>{run.data ? STAGE_LABEL[run.data.stage] : "unknown stage"}</strong>.
          </p>
          <p className={styles.muted}>
            Run ID <span className="mono">{runId}</span>
          </p>
        </div>
      ) : (
        <>
          {candidates.fallback_note ? (
            <p className={styles.notice}>
              <Tag kind="provisional">Fallback used</Tag> {candidates.fallback_note}
            </p>
          ) : null}
          <OptionTable options={candidates.options} benchmark={candidates.benchmark} />
          {candidates.saving_options.length > 0 ? (
            <table className={styles.table}>
              <caption>Ways to reach the goal by changing the saving plan</caption>
              <thead>
                <tr>
                  <th scope="col">Option</th>
                  <th scope="col" className={styles.numCol}>Monthly contribution</th>
                  <th scope="col" className={styles.numCol}>Horizon</th>
                  <th scope="col" className={styles.numCol}>Probability, today&apos;s money</th>
                </tr>
              </thead>
              <tbody>
                {candidates.saving_options.map((option) => (
                  <tr key={option.name}>
                    <th scope="row">{option.name}</th>
                    <td className={`${styles.numCol} num`}>{formatAmount(option.monthly_saving)}</td>
                    <td className={`${styles.numCol} num`}>{option.years} years</td>
                    <td className={`${styles.numCol} num`}>{formatProbability(option.p_goal_real)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}
        </>
      )}
    </section>
  );
}

function OptionTable({ options, benchmark }: { options: StrategyOption[]; benchmark: StrategyOption }) {
  const rows = [...options.map((option) => ({ option, benchmark: false })), { option: benchmark, benchmark: true }];
  return (
    <table className={styles.table}>
      <caption>Allocation options tested against the goal</caption>
      <thead>
        <tr>
          <th scope="col">Option</th>
          <th scope="col" className={styles.numCol}>Expected return</th>
          <th scope="col" className={styles.numCol}>Volatility</th>
          <th scope="col" className={styles.numCol}>Probability, today&apos;s money</th>
          <th scope="col" className={styles.numCol}>Median value, today&apos;s money</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ option, benchmark: isBenchmark }) => (
          <tr key={`${option.name}-${isBenchmark}`}>
            <th scope="row">
              {option.name} {isBenchmark ? <Tag kind="model">Equal-weight benchmark</Tag> : null}
            </th>
            <td className={`${styles.numCol} num`}>{formatRate(option.expected_return)}</td>
            <td className={`${styles.numCol} num`}>{formatRate(option.volatility)}</td>
            <td className={`${styles.numCol} num`}>{formatProbability(option.p_goal_real)}</td>
            <td className={`${styles.numCol} num`}>{formatAmount(option.median_real_value)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
