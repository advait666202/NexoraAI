"use client";

import { Tag } from "@/components/tag";
import type { PlanPreview } from "@/lib/api/types";
import { formatAmount, formatProbability, formatRate, formatUtc } from "@/lib/format";
import { previewEvidenceRecord } from "@/lib/preview-evidence";
import styles from "../dashboard.module.css";

/**
 * How the Python engine computed the preview: the formulas in apps/api/nexora/engine (tvm.py
 * and monte_carlo.py), written out with the inputs the engine used, beside the results it
 * returned. Nothing is computed here: inputs are shown as entered, the 12 x n month count is
 * written as a product, and every result is the engine's own figure.
 */
export function EngineWorkings({ data }: { data: PlanPreview }) {
  const { goal, assumptions: a } = data;
  const r = `${a.annual_rate}`;
  const n = `${goal.years}`;
  const months = (
    <>
      12·{n}
    </>
  );
  const growth = (
    <>
      (1 + {r}/12)<sup>{months}</sup>
    </>
  );
  const mcSource = previewEvidenceRecord(data, "p_goal_real")?.source_name ?? "Nexora engine: Monte Carlo simulation";
  const tvmSource = previewEvidenceRecord(data, "future_value")?.source_name ?? "Nexora engine: time value of money";

  return (
    <section className={styles.workings} aria-labelledby="workings-title">
      <div className={styles.workingsHead}>
        <h3 id="workings-title">How the Python engine computed these figures</h3>
        <Tag kind="model">Engine output</Tag>
      </div>
      <p className={styles.workingsLead}>
        {data.computed_at ? (
          <>
            Computed by <code>nexora.engine</code> on {formatUtc(data.computed_at)}. The formulas are
            the engine&apos;s own, shown with the inputs it used. Nothing is recalculated in your
            browser.
          </>
        ) : (
          <>
            Mock mode: these are fixed example figures and the engine did not run. The formulas are
            the ones the Python engine uses.
          </>
        )}
      </p>

      <dl className={styles.workingsInputs}>
        <div>
          <dt>PV, savings today</dt>
          <dd className="num">{formatAmount(goal.current_savings)}</dd>
        </div>
        <div>
          <dt>PMT, each month</dt>
          <dd className="num">{formatAmount(goal.monthly_saving)}</dd>
        </div>
        <div>
          <dt>G, goal in today&apos;s money</dt>
          <dd className="num">{formatAmount(goal.target_amount)}</dd>
        </div>
        <div>
          <dt>n, years</dt>
          <dd className="num">{goal.years}</dd>
        </div>
        <div>
          <dt>r, expected return</dt>
          <dd className="num">{formatRate(a.annual_rate)} a year</dd>
        </div>
        <div>
          <dt>i, inflation</dt>
          <dd className="num">{formatRate(a.inflation)} a year</dd>
        </div>
        <div>
          <dt>σ, volatility</dt>
          <dd className="num">{formatRate(a.volatility)} a year</dd>
        </div>
      </dl>

      <ol className={styles.formulas}>
        <li className={styles.formula}>
          <p className={styles.formulaName}>Future value, before inflation</p>
          <p className={styles.formulaMath}>
            FV = PV · (1 + r/12)<sup>12n</sup> + PMT · [(1 + r/12)<sup>12n</sup> − 1] ÷ (r/12)
          </p>
          <p className={styles.formulaWith}>
            = {formatAmount(goal.current_savings)} · {growth} + {formatAmount(goal.monthly_saving)} · [{growth} − 1] ÷ ({r}/12)
          </p>
          <p className={styles.formulaResult}>
            <span>Engine result</span> <strong className="num">{formatAmount(data.future_value)} AED</strong>
          </p>
          <p className={styles.formulaNote}>Monthly compounding, contributions at the end of each month. {tvmSource}.</p>
        </li>

        <li className={styles.formula}>
          <p className={styles.formulaName}>Value in today&apos;s money</p>
          <p className={styles.formulaMath}>
            Real = FV ÷ (1 + i)<sup>n</sup>
          </p>
          <p className={styles.formulaWith}>
            = {formatAmount(data.future_value)} ÷ (1 + {a.inflation})<sup>{n}</sup>
          </p>
          <p className={styles.formulaResult}>
            <span>Engine result</span> <strong className="num">{formatAmount(data.real_value)} AED</strong>
          </p>
          <p className={styles.formulaNote}>Inflation compounded yearly.</p>
        </li>

        <li className={styles.formula}>
          <p className={styles.formulaName}>Monthly saving that reaches the goal</p>
          <p className={styles.formulaMath}>
            PMT* = max(0, G · (1 + i)<sup>n</sup> − PV · (1 + r/12)<sup>12n</sup>) ÷ {"{"}[(1 + r/12)
            <sup>12n</sup> − 1] ÷ (r/12){"}"}
          </p>
          <p className={styles.formulaWith}>
            = max(0, {formatAmount(goal.target_amount)} · (1 + {a.inflation})<sup>{n}</sup> −{" "}
            {formatAmount(goal.current_savings)} · {growth}) ÷ {"{"}[{growth} − 1] ÷ ({r}/12){"}"}
          </p>
          <p className={styles.formulaResult}>
            <span>Engine result</span>{" "}
            <strong className="num">{formatAmount(data.required_monthly_saving)} AED a month</strong>
          </p>
          <p className={styles.formulaNote}>
            The goal is first turned into future money, G · (1 + i)<sup>n</sup>. Zero when today&apos;s
            savings already reach it.
          </p>
        </li>

        <li className={styles.formula}>
          <p className={styles.formulaName}>Monte Carlo simulation</p>
          <p className={styles.formulaMath}>
            σ<sub>m</sub> = σ ÷ √12, μ<sub>m</sub> = ln(1 + r/12) − σ<sub>m</sub>
            <sup>2</sup> ÷ 2, G<sub>t</sub> = exp(μ<sub>m</sub> + σ<sub>m</sub> · Z<sub>t</sub>), Z
            <sub>t</sub> ~ N(0, 1)
          </p>
          <p className={styles.formulaWith}>
            Each month: B<sub>t</sub> = B<sub>t−1</sub> · G<sub>t</sub> + PMT, from B<sub>0</sub> = PV,
            over {months} months, with σ = {a.volatility}.
          </p>
          <div className={styles.formulaResults}>
            <p className={styles.formulaResult}>
              <span>Paths reaching G in today&apos;s money</span>{" "}
              <strong className="num">{formatProbability(data.p_goal_real)}</strong>
            </p>
            <p className={styles.formulaResult}>
              <span>Paths reaching G before inflation</span>{" "}
              <strong className="num">{formatProbability(data.p_goal_nominal)}</strong>
            </p>
            {data.monte_carlo ? (
              <>
                <p className={styles.formulaResult}>
                  <span>Median B<sub>n</sub> ÷ (1 + i)<sup>n</sup></span>{" "}
                  <strong className="num">{formatAmount(data.monte_carlo.median_real)} AED</strong>
                </p>
                <p className={styles.formulaResult}>
                  <span>Mean B<sub>n</sub> ÷ (1 + i)<sup>n</sup></span>{" "}
                  <strong className="num">{formatAmount(data.monte_carlo.mean_real)} AED</strong>
                </p>
              </>
            ) : null}
          </div>
          <p className={styles.formulaNote}>
            The drift keeps the expected monthly growth at 1 + r/12. {mcSource}.{" "}
            {data.monte_carlo
              ? "The yearly percentile bands are in Range of outcomes above."
              : "This API does not return the mean, median and yearly bands yet."}
          </p>
        </li>
      </ol>
    </section>
  );
}
