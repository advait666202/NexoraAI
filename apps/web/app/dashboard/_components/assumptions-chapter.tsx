"use client";

import { EvidenceReference } from "@/components/evidence-reference";
import { Tag } from "@/components/tag";
import type { ApiError } from "@/lib/api/errors";
import type { Goal, PlanPreview, RunState } from "@/lib/api/types";
import { type FiguresFor, GOAL_NOUN } from "@/lib/figures-for";
import { formatRate, formatUtc } from "@/lib/format";
import styles from "../dashboard.module.css";
import { VolatilityModel } from "./volatility-model";

interface AssumptionsChapterProps {
  id: string;
  preview: { data: PlanPreview | null; error: ApiError | null; figuresFor: FiguresFor; stale: boolean };
  run: RunState | null;
  /** The goal on screen, to mark run figures that belong to an earlier goal. */
  goal: Goal | null;
}

/** design.md 7.2 item 7: assumptions, provenance and freshness, as the API returns them. */
export function AssumptionsChapter({ id, preview, run, goal }: AssumptionsChapterProps) {
  const assumptions = preview.data?.assumptions ?? null;
  const quality = run?.data_quality_report ?? null;

  const rows = assumptions
    ? [
        { key: "rate", label: "Expected return", value: assumptions.annual_rate, use: "Grows savings and contributions, compounded monthly." },
        { key: "inflation", label: "Inflation", value: assumptions.inflation, use: "Converts the estimate to today's money." },
        { key: "volatility", label: "Volatility", value: assumptions.volatility, use: "Sets how widely the simulated market paths spread." },
      ]
    : [];

  return (
    <section id={id} className={styles.chapter} aria-labelledby={`${id}-title`}>
      <div className={styles.chapterHead}>
        <h2 id={`${id}-title`}>Assumptions and freshness</h2>
      </div>

      {assumptions ? (
        <table className={styles.table}>
          <caption>
            Planning assumptions behind every estimate
            {preview.figuresFor === "your-goal" ? null : `, as used for ${GOAL_NOUN[preview.figuresFor]}`}
          </caption>
          <thead>
            <tr>
              <th scope="col">Assumption</th>
              <th scope="col">What it does</th>
              <th scope="col">Provenance</th>
              <th scope="col" className={styles.numCol}>Value</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key}>
                <th scope="row">
                  {row.label}
                  <EvidenceReference
                    subject={`the ${row.label.toLowerCase()} assumption`}
                    detail={{
                      source: "Supplied by Nexora with the preview response.",
                      date: preview.data?.computed_at ? formatUtc(preview.data.computed_at) : null,
                      url: null,
                      status: { kind: "assumption", label: "Supplied by Nexora" },
                    }}
                  />
                </th>
                <td className={styles.muted}>{row.use}</td>
                <td>
                  <Tag kind="assumption">Supplied by Nexora</Tag>
                </td>
                <td className={`${styles.numCol} num`}>{formatRate(row.value)} a year</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className={styles.muted}>
          The assumptions appear with the estimate. {preview.error ? preview.error.message : null}
        </p>
      )}

      <VolatilityModel risk={run?.risk_metrics ?? null} runGoal={run?.goal ?? null} goal={goal} />

      <div className={styles.freshness}>
        <h3>Freshness</h3>
        <dl className={styles.freshList}>
          <div>
            <dt>Estimate date</dt>
            <dd>
              {preview.data?.computed_at ? (
                <>Computed by the engine on {formatUtc(preview.data.computed_at)}</>
              ) : (
                <Tag kind="provisional">Not provided by the API</Tag>
              )}
            </dd>
          </div>
          <div>
            <dt>Matches your goal</dt>
            <dd>
              {!preview.data ? (
                "No estimate yet"
              ) : preview.figuresFor === "example-goal" ? (
                <>
                  <Tag kind="provisional">Example goal</Tag> No. Mock mode only has figures for the example
                  goal.
                </>
              ) : preview.stale ? (
                <>
                  <Tag kind="stale">Out of date</Tag> No. These figures were returned for your earlier goal.
                </>
              ) : (
                <Tag kind="input">Yes, returned for your current goal</Tag>
              )}
            </dd>
          </div>
          <div>
            <dt>Data quality</dt>
            <dd>
              {quality ? (
                quality.passed ? (
                  <Tag kind="confirmed">Quality gate passed</Tag>
                ) : (
                  <Tag kind="alert">Quality gate failed</Tag>
                )
              ) : (
                "Reported by the full analysis; none returned yet."
              )}
            </dd>
          </div>
          {quality && quality.licence_notes.length > 0 ? (
            <div>
              <dt>Licence notes</dt>
              <dd>
                <ul>
                  {quality.licence_notes.map((note) => (
                    <li key={note}>{note}</li>
                  ))}
                </ul>
              </dd>
            </div>
          ) : null}
          {quality && quality.stale_series.length > 0 ? (
            <div>
              <dt>Stale series</dt>
              <dd>
                <ul>
                  {quality.stale_series.map((series) => (
                    <li key={series}>{series}</li>
                  ))}
                </ul>
              </dd>
            </div>
          ) : null}
        </dl>
      </div>
    </section>
  );
}
