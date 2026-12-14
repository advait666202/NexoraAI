"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { OptionTable, SavingTable } from "@/app/dashboard/_components/options-chapter";
import { NewsDataCredit, SyntheticDataNote } from "@/components/data-notes";
import { OutcomeFan } from "@/components/charts/outcome-fan";
import { Reveal } from "@/components/motion/reveal";
import { SplitWords } from "@/components/motion/split-words";
import { EvidenceReference, type EvidenceDetail } from "@/components/evidence-reference";
import { Tag } from "@/components/tag";
import { api, isAbort } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import type { RunReport } from "@/lib/api/types";
import { isNewsEvidence, isSyntheticSymbol, syntheticSymbols } from "@/lib/data-sources";
import { formatAmount, formatProbability, formatRate, formatUtc } from "@/lib/format";
import { goalTypeCopy } from "@/lib/goal-types";
import { usePlan } from "@/lib/plan-context";
import { riskRecordEvidence } from "@/lib/risk-evidence";
import { AGENT_LABEL, ISSUE_LABEL, RISK_LABEL } from "@/lib/run-labels";
import shared from "../../review/review.module.css";
import styles from "../report.module.css";

type Load =
  | { key: string; status: "ready"; report: RunReport }
  | { key: string; status: "error"; error: ApiError };

/**
 * The report (GET /runs/{id}/report): the plan as approved, written by the API once the person
 * approves it. Every figure is the engine's, as returned; the page adds none.
 */
export function ReportView() {
  const { runId } = usePlan();
  const [attempt, setAttempt] = useState(0);
  const [load, setLoad] = useState<Load | null>(null);
  const key = `${runId}#${attempt}`;

  useEffect(() => {
    if (!runId) return;
    const controller = new AbortController();
    api
      .getReport(runId, controller.signal)
      .then((report) => setLoad({ key, status: "ready", report }))
      .catch((error: unknown) => {
        if (isAbort(error) || controller.signal.aborted) return;
        setLoad({ key, status: "error", error: error instanceof ApiError ? error : new ApiError("bad_response", null) });
      });
    return () => controller.abort();
  }, [runId, key]);

  if (!runId) {
    return (
      <div className={shared.page}>
        <h1 className={shared.title}>Your report</h1>
        <div className={shared.empty}>
          <p className={shared.emptyLead}>There is no report yet.</p>
          <p className={shared.muted}>A report is written when you approve the plan an analysis produced.</p>
          <Link href="/setup" className={shared.primaryLink}>
            Set up your goal <span aria-hidden="true">→</span>
          </Link>
        </div>
      </div>
    );
  }

  const current = load && load.key === key ? load : null;
  const report = current?.status === "ready" ? current.report : null;
  const synthetic = report
    ? syntheticSymbols({ risk: report.risk_metrics, strategy: report.strategy_candidates })
    : [];
  const syntheticEvidence = report?.evidence.some(
    (record) => isSyntheticSymbol(record.source_id) || isSyntheticSymbol(record.publisher),
  );

  return (
    <Reveal className={shared.page}>
      <header className={styles.header}>
        <div className={shared.headerText}>
          <h1 className={shared.title} data-reveal="words">
            <SplitWords text="Your report" />
          </h1>
          <p className={shared.statement}>
            {report?.approval?.decided_at
              ? `Approved on ${formatUtc(report.approval.decided_at)}.`
              : current?.status === "error"
                ? current.error.kind === "conflict"
                  ? "Not written yet."
                  : "The report is not available."
                : "Reading the report…"}
          </p>
          {report ? (
            <dl className={shared.meta}>
              <div>
                <dt>Run ID</dt>
                <dd className="mono">{report.run_id}</dd>
              </div>
              <div>
                <dt>Written</dt>
                <dd>{formatUtc(report.generated_at)}</dd>
              </div>
            </dl>
          ) : null}
        </div>
        {report ? (
          <button type="button" className={styles.printButton} onClick={() => window.print()}>
            Print or save as PDF
          </button>
        ) : null}
      </header>

      {current?.status === "error" ? (
        <div className={shared.empty} role={current.error.kind === "conflict" ? "status" : "alert"}>
          {current.error.kind === "conflict" ? (
            <>
              <p className={shared.emptyLead}>The report is written once you approve the plan.</p>
              <p className={shared.muted}>{current.error.serverDetail ?? current.error.message}</p>
              <Link href="/review" className={shared.primaryLink}>
                Open your review <span aria-hidden="true">→</span>
              </Link>
            </>
          ) : (
            <>
              <p className={shared.emptyLead}>
                <Tag kind="alert">Not loaded</Tag> {current.error.serverDetail ?? current.error.message}
              </p>
              <button type="button" className={styles.printButton} onClick={() => setAttempt((n) => n + 1)}>
                Try again
              </button>
            </>
          )}
        </div>
      ) : null}

      {!current ? (
        <div className={shared.loading} role="status">
          <span className="visually-hidden">Loading the report</span>
          <span aria-hidden="true" />
          <span aria-hidden="true" />
        </div>
      ) : null}

      {report ? (
        <div className={styles.body}>
          <Section id="decision" title="Your decision">
            <p className={shared.verdict}>
              <Tag kind="confirmed">{report.approval?.decision === "approve" ? "Approved" : "Decided"}</Tag>
              {report.approval?.decided_at ? <span>{formatUtc(report.approval.decided_at)}</span> : null}
            </p>
            {report.approval?.note ? <blockquote className={shared.noteQuote}>{report.approval.note}</blockquote> : null}
            <p className={shared.muted}>Approving records your decision. Nexora never invests or trades.</p>
          </Section>

          <Section id="goal" title="The goal">
            <dl className={shared.facts}>
              <Fact label="Planning for" value={goalTypeCopy(report.goal.goal_type)?.label ?? "Savings goal"} />
              <Fact label="Goal, today's money" value={`${formatAmount(report.goal.target_amount)} AED`} num />
              <Fact label="Horizon" value={`${report.goal.years} years`} num />
              <Fact label="Savings today" value={`${formatAmount(report.goal.current_savings)} AED`} num />
              <Fact label="Each month" value={`${formatAmount(report.goal.monthly_saving)} AED`} num />
              <Fact label="Risk comfort" value={RISK_LABEL[report.goal.risk_comfort]} />
            </dl>
          </Section>

          {report.monte_carlo_result ? (
            <Section id="outcomes" title="Range of outcomes">
              <dl className={shared.figures}>
                <Figure label="Chance of reaching the goal, today's money" value={formatProbability(report.monte_carlo_result.p_goal_real)} />
                <Figure label="Chance before inflation" value={formatProbability(report.monte_carlo_result.p_goal_nominal)} />
                <Figure label="Median at the horizon, today's money" value={`${formatAmount(report.monte_carlo_result.median_real)} AED`} />
                <Figure label="Mean at the horizon, today's money" value={`${formatAmount(report.monte_carlo_result.mean_real)} AED`} />
              </dl>
              <OutcomeFan rows={report.monte_carlo_result.percentiles_by_year} goal={report.goal.target_amount} />
              <div className={styles.tableWrap} tabIndex={0} role="region" aria-label="Value by year, in today's money">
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
                    {report.monte_carlo_result.percentiles_by_year.map((row) => (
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
              <p className={shared.help}>
                Nexora engine: Monte Carlo simulation at the planning assumptions, 10,000 seeded paths.
              </p>
            </Section>
          ) : null}

          {report.risk_metrics ? (
            <Section id="risk" title="Risk">
              <SyntheticDataNote
                symbols={syntheticSymbols({ risk: report.risk_metrics })}
                subject="These risk figures"
              />
              <dl className={shared.figures}>
                <Figure label="Volatility used" value={`${formatRate(report.risk_metrics.volatility_used)} a year`} />
                <Figure
                  label="Chance of reaching the goal with the fitted model"
                  value={formatProbability(report.risk_metrics.p_goal_real)}
                  evidence={riskRecordEvidence(report.risk_metrics, "baseline")}
                />
                <Figure
                  label="Largest fall in the price history"
                  value={formatProbability(report.risk_metrics.max_drawdown)}
                  evidence={riskRecordEvidence(report.risk_metrics, "max_drawdown")}
                />
                <Figure label="Daily loss in the worst 5% of days (CVaR 95%)" value={formatProbability(report.risk_metrics.cvar_95)} />
                {report.risk_metrics.var_1y_95 != null ? (
                  <Figure
                    label="1-year value at risk, 95%"
                    value={formatProbability(report.risk_metrics.var_1y_95)}
                    evidence={riskRecordEvidence(report.risk_metrics, "var_1y_95")}
                  />
                ) : null}
              </dl>
              {report.risk_metrics.volatility_model ? (
                <p className={shared.muted}>
                  {report.risk_metrics.volatility_model.model}
                  {report.risk_metrics.volatility_model.series
                    ? `, fitted on ${report.risk_metrics.volatility_model.observations} daily returns of ${report.risk_metrics.volatility_model.series}`
                    : ""}
                  . Current volatility {formatRate(report.risk_metrics.volatility_model.current_volatility)}, long-run{" "}
                  {formatRate(report.risk_metrics.volatility_model.long_run_volatility)} a year.
                  {report.risk_metrics.volatility_model.fallback_reason
                    ? ` ${report.risk_metrics.volatility_model.fallback_reason}`
                    : ""}
                </p>
              ) : null}
            </Section>
          ) : null}

          {report.strategy_candidates ? (
            <Section id="options" title="Options">
              {report.strategy_candidates.fallback_note ? (
                <p className={shared.note}>
                  <Tag kind="provisional">Fallback used</Tag> {report.strategy_candidates.fallback_note}
                </p>
              ) : null}
              <SyntheticDataNote symbols={synthetic} subject="These options" />
              <OptionTable options={report.strategy_candidates.options} benchmark={report.strategy_candidates.benchmark} />
              {report.strategy_candidates.saving_options.length ? (
                <SavingTable options={report.strategy_candidates.saving_options} />
              ) : null}
            </Section>
          ) : null}

          {report.validation_report ? (
            <Section id="checks" title="Checks">
              <p className={shared.verdict}>
                <Tag kind={report.validation_report.passed ? "confirmed" : "alert"}>
                  Validation {report.validation_report.passed ? "passed" : "not passed"}
                </Tag>
                {report.data_quality_report ? (
                  <Tag kind={report.data_quality_report.passed ? "confirmed" : "alert"}>
                    Quality gate {report.data_quality_report.passed ? "passed" : "failed"}
                  </Tag>
                ) : null}
              </p>
              <p className={shared.muted}>
                What the critic found:{" "}
                {report.validation_report.issues.length
                  ? `${report.validation_report.issues.length} finding${report.validation_report.issues.length === 1 ? "" : "s"}.`
                  : "no findings."}
              </p>
              {report.validation_report.issues.length ? (
                <ul className={shared.issues}>
                  {report.validation_report.issues.map((issue, index) => (
                    <li key={`${issue.type}-${index}`}>
                      <span className={shared.issueType}>{ISSUE_LABEL[issue.type]}</span>
                      <span>{issue.detail}</span>
                      {issue.agent_to_rerun ? (
                        <span className={shared.issueAgent}>Asked {AGENT_LABEL[issue.agent_to_rerun]} to run again.</span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : null}
              {report.data_quality_report?.licence_notes.length ? (
                <ul className={shared.notes} aria-label="Licence notes from the quality gate">
                  {report.data_quality_report.licence_notes.map((note) => (
                    <li key={note}>{note}</li>
                  ))}
                </ul>
              ) : null}
            </Section>
          ) : null}

          <Section id="sources" title="Sources">
            <p className={shared.muted}>
              {report.evidence.length} evidence record{report.evidence.length === 1 ? "" : "s"} back this report.
              {syntheticEvidence ? " The price history among them is synthetic, not market data." : ""}
            </p>
            {report.evidence.some(isNewsEvidence) ? <NewsDataCredit /> : null}
            <Link href="/evidence" className={shared.secondaryLink}>
              See every source <span aria-hidden="true">→</span>
            </Link>
          </Section>

          <p className={shared.small}>Decision support only. Not regulated financial advice.</p>
        </div>
      ) : null}
    </Reveal>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section className={shared.section} aria-labelledby={`report-${id}`} data-reveal="up">
      <h2 id={`report-${id}`} className={shared.sectionTitle}>
        {title}
      </h2>
      {children}
    </section>
  );
}

function Fact({ label, value, num = false }: { label: string; value: string; num?: boolean }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd className={num ? "num" : undefined}>{value}</dd>
    </div>
  );
}

function Figure({ label, value, evidence }: { label: string; value: string; evidence?: EvidenceDetail }) {
  return (
    <div className={shared.figure}>
      <dt>{label}</dt>
      <dd className={`${shared.figureValue} num`}>{value}</dd>
      {evidence ? (
        <dd>
          <EvidenceReference subject={label.toLowerCase()} detail={evidence} />
        </dd>
      ) : null}
    </div>
  );
}
