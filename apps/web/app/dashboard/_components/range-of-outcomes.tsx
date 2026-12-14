"use client";

import { OutcomeFan } from "@/components/charts/outcome-fan";
import { EvidenceReference } from "@/components/evidence-reference";
import type { PlanPreview } from "@/lib/api/types";
import type { FiguresFor } from "@/lib/figures-for";
import { GOAL_NOUN } from "@/lib/figures-for";
import { formatAmount } from "@/lib/format";
import { previewEvidence } from "@/lib/preview-evidence";
import styles from "../dashboard.module.css";

/**
 * The spread behind the estimate: the engine's mean and median at the horizon and its 10th to
 * 90th percentiles for every year (PlanPreview.monte_carlo), drawn as a fan and listed in a
 * table. Shown only when the API returned the simulation; nothing here is computed.
 */
export function RangeOfOutcomes({ data, figuresFor }: { data: PlanPreview; figuresFor: FiguresFor }) {
  const simulation = data.monte_carlo;
  if (!simulation || simulation.percentiles_by_year.length < 2) return null;
  const horizon = data.goal.years;
  return (
    <section className={styles.spread} aria-labelledby="range-title">
      <div className={styles.workingsHead}>
        <h3 id="range-title">Range of outcomes</h3>
      </div>
      <p className={styles.workingsLead}>
        10,000 simulated market paths for {GOAL_NOUN[figuresFor]}, in today&apos;s money. Half of the paths end
        inside the dark band; 8 in 10 inside the light one.
      </p>
      <dl className={styles.spreadFigures}>
        <div>
          <dt>Median after {horizon} years</dt>
          <dd className="num">{formatAmount(simulation.median_real)} AED</dd>
          <dd>
            <EvidenceReference
              subject="the median"
              detail={previewEvidence(data, "median_real", "The middle simulated path at the horizon, in today's money.")}
            />
          </dd>
        </div>
        <div>
          <dt>Mean after {horizon} years</dt>
          <dd className="num">{formatAmount(simulation.mean_real)} AED</dd>
          <dd>
            <EvidenceReference
              subject="the mean"
              detail={previewEvidence(data, "mean_real", "The average of all simulated paths at the horizon, in today's money.")}
            />
          </dd>
        </div>
      </dl>
      <OutcomeFan rows={simulation.percentiles_by_year} goal={data.goal.target_amount} />
      <details className={styles.spreadTable}>
        <summary>Every year, in figures</summary>
        <div className={styles.spreadTableWrap} tabIndex={0} role="region" aria-label="Value by year, in today's money">
          <table className={styles.table}>
            <caption>Value by year, in today&apos;s money (AED), from the engine</caption>
            <thead>
              <tr>
                <th scope="col">Year</th>
                <th scope="col">10th</th>
                <th scope="col">25th</th>
                <th scope="col">Median</th>
                <th scope="col">75th</th>
                <th scope="col">90th</th>
              </tr>
            </thead>
            <tbody>
              {simulation.percentiles_by_year.map((row) => (
                <tr key={row.year}>
                  <th scope="row" className="num">
                    {row.year}
                  </th>
                  <td className="num">{formatAmount(row.p10)}</td>
                  <td className="num">{formatAmount(row.p25)}</td>
                  <td className="num">{formatAmount(row.p50)}</td>
                  <td className="num">{formatAmount(row.p75)}</td>
                  <td className="num">{formatAmount(row.p90)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
