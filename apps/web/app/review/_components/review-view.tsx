"use client";

import Link from "next/link";
import { useState } from "react";
import { useRunPolling } from "@/app/analysis/_components/use-run-polling";
import { OptionTable, SavingTable } from "@/app/dashboard/_components/options-chapter";
import { NewsDataCredit, SyntheticDataNote } from "@/components/data-notes";
import { DotField } from "@/components/dots/dot-field";
import { stageIcons } from "@/components/dots/shapes";
import { EvidenceReference, type EvidenceDetail } from "@/components/evidence-reference";
import { Reveal } from "@/components/motion/reveal";
import { SplitWords } from "@/components/motion/split-words";
import { Tag } from "@/components/tag";
import type { Evidence, RunState } from "@/lib/api/types";
import { isNewsEvidence, syntheticSymbols } from "@/lib/data-sources";
import { formatAmount, formatProbability, formatRate, formatUtc } from "@/lib/format";
import { goalTypeCopy } from "@/lib/goal-types";
import { usePlan } from "@/lib/plan-context";
import { riskRecordEvidence } from "@/lib/risk-evidence";
import { AGENT_LABEL, ISSUE_LABEL, RISK_LABEL } from "@/lib/run-labels";
import { STAGE_LABEL } from "@/lib/stages";
import { WORKFLOW } from "@/lib/workflow";
import { DecisionPanel } from "./decision-panel";
import styles from "../review.module.css";

/** Every evidence record in the run, each source once (the order of RunState.all_evidence). */
function runEvidence(run: RunState): Evidence[] {
  const seen = new Set<string>();
  const parts = [
    run.market_research?.evidence ?? [],
    run.fundamental_analysis?.evidence ?? [],
    run.sentiment_evidence?.evidence ?? [],
    run.risk_metrics?.volatility_model?.evidence ?? [],
  ];
  return parts.flat().filter((record) => (seen.has(record.source_id) ? false : (seen.add(record.source_id), true)));
}

/**
 * Review (design.md 6.1, the human-in-the-loop step): the plan the agents produced, the
 * critic's findings, the data checks and the evidence, then the decision. Every value is
 * shown as the API returned it.
 */
export function ReviewView() {
  const { runId } = usePlan();
  const poll = useRunPolling(runId);
  const [decided, setDecided] = useState<RunState | null>(null);
  const run = decided && decided.run_id === runId ? decided : poll.run;

  if (!runId) {
    return (
      <div className={styles.page}>
        <header className={styles.header}>
          <h1 className={styles.title}>Your review</h1>
        </header>
        <div className={styles.empty}>
          <p className={styles.emptyLead}>There is nothing to review yet.</p>
          <p className={styles.muted}>
            A review opens when an analysis you started pauses for your decision. Set up your goal and
            start the analysis.
          </p>
          <Link href="/setup" className={styles.primaryLink}>
            Set up your goal <span aria-hidden="true">→</span>
          </Link>
        </div>
      </div>
    );
  }

  const stage = run?.stage ?? "queued";
  const stepIndex = Math.max(0, WORKFLOW.findIndex((step) => step.stages.includes(stage)));
  const evidence = run ? runEvidence(run) : [];
  const synthetic = run
    ? syntheticSymbols({ risk: run.risk_metrics, strategy: run.strategy_candidates, market: run.market_research })
    : [];
  const news = run?.sentiment_evidence ?? null;

  return (
    <Reveal className={styles.page}>
      <header className={styles.header}>
        <div className={styles.headerText}>
          <h1 className={styles.title} data-reveal="words">
            <SplitWords text="Your review" />
          </h1>
          <p className={styles.statement} aria-live="polite">
            <span key={stage} className={styles.swap}>
              {poll.loading && !run
                ? "Reading the run…"
                : !run && poll.error
                  ? "The run could not be read."
                  : stage === "awaiting_approval"
                  ? "The agents have finished. Check the plan, then decide."
                  : stage === "completed"
                    ? "You approved this plan."
                    : stage === "failed"
                      ? "The analysis stopped before review."
                      : stage === "changes_requested"
                        ? "The agents are revising the plan."
                        : `The agents are still working: step ${stepIndex + 1} of ${WORKFLOW.length}, ${WORKFLOW[stepIndex].title}.`}
            </span>
          </p>
          <dl className={styles.meta}>
            <div>
              <dt>Run ID</dt>
              <dd className="mono">{runId}</dd>
            </div>
            {run ? (
              <div>
                <dt>Status from the API</dt>
                <dd>{STAGE_LABEL[run.stage]}</dd>
              </div>
            ) : null}
          </dl>
          {poll.error ? (
            <p className={styles.note} role="alert">
              <Tag kind="alert">Update failed</Tag> {poll.error.serverDetail ?? poll.error.message}
            </p>
          ) : null}
        </div>
        <div className={styles.headerVisual}>
          <DotField shape={stageIcons.approval} shapeKey="review" cell={9} intro="converge" interactive />
        </div>
      </header>

      {run?.stage === "failed" ? (
        <div className={styles.failed} role="alert">
          <p>
            <Tag kind="alert">Stopped</Tag> {run.error ?? "The API did not say why."}
          </p>
          <Link href="/setup" className={styles.secondaryLink}>
            Start a new analysis
          </Link>
        </div>
      ) : null}

      {run ? (
        <div className={styles.layout}>
          <div className={styles.content}>
            <Section id="goal" title="The goal">
              <dl className={styles.facts}>
                <Fact label="Planning for" value={goalTypeCopy(run.goal.goal_type)?.label ?? "Savings goal"} />
                <Fact label="Goal, today's money" value={`${formatAmount(run.goal.target_amount)} AED`} num />
                <Fact label="Horizon" value={`${run.goal.years} years`} num />
                <Fact label="Savings today" value={`${formatAmount(run.goal.current_savings)} AED`} num />
                <Fact label="Each month" value={`${formatAmount(run.goal.monthly_saving)} AED`} num />
                <Fact label="Risk comfort" value={RISK_LABEL[run.goal.risk_comfort]} />
              </dl>
              <p>
                <Tag kind="input">User-provided</Tag>
              </p>
            </Section>

            {run.monte_carlo_result || run.risk_metrics ? (
              <Section id="figures" title="What the engine found">
                <dl className={styles.figures}>
                  {run.monte_carlo_result ? (
                    <>
                      <Figure
                        label="Chance of reaching the goal, today's money"
                        value={formatProbability(run.monte_carlo_result.p_goal_real)}
                        note="Simulation at the planning assumptions, the same as the preview."
                      />
                      <Figure
                        label="Chance of reaching the goal amount before inflation"
                        value={formatProbability(run.monte_carlo_result.p_goal_nominal)}
                      />
                      <Figure
                        label="Median value at the horizon, today's money"
                        value={`${formatAmount(run.monte_carlo_result.median_real)} AED`}
                      />
                    </>
                  ) : null}
                  {run.risk_metrics ? (
                    <>
                      <Figure
                        label="Chance of reaching the goal with the fitted volatility model"
                        value={formatProbability(run.risk_metrics.p_goal_real)}
                        note={run.risk_metrics.volatility_model?.model ?? undefined}
                        evidence={riskRecordEvidence(run.risk_metrics, "baseline")}
                      />
                      <Figure
                        label="Volatility the risk agent used"
                        value={`${formatRate(run.risk_metrics.volatility_used)} a year`}
                      />
                      <Figure
                        label="Largest fall in the price history"
                        value={formatProbability(run.risk_metrics.max_drawdown)}
                        note={run.risk_metrics.volatility_model?.series ? `Series ${run.risk_metrics.volatility_model.series}.` : undefined}
                        evidence={riskRecordEvidence(run.risk_metrics, "max_drawdown")}
                      />
                    </>
                  ) : null}
                </dl>
                {run.risk_metrics ? (
                  <SyntheticDataNote
                    symbols={syntheticSymbols({ risk: run.risk_metrics, market: run.market_research })}
                    subject="The fitted-model chance, the volatility and the largest fall"
                  />
                ) : null}
                <EvidenceReference
                  subject="the engine figures"
                  detail={{
                    source: "Nexora engine: Monte Carlo simulation and the Quantitative Risk agent's volatility model.",
                    method:
                      "10,000 seeded paths of monthly returns; the risk agent fits GARCH(1,1) with Student-t errors to the longest price series, or falls back to constant volatility.",
                    date: null,
                    url: null,
                    status: { kind: "model", label: "Model output" },
                  }}
                />
              </Section>
            ) : null}

            {run.strategy_candidates ? (
              <Section id="options" title="The options">
                {run.strategy_candidates.fallback_note ? (
                  <p className={styles.note}>
                    <Tag kind="provisional">Fallback used</Tag> {run.strategy_candidates.fallback_note}
                  </p>
                ) : null}
                <SyntheticDataNote symbols={synthetic} subject="These options" />
                <OptionTable
                  options={run.strategy_candidates.options}
                  benchmark={run.strategy_candidates.benchmark}
                />
                {run.strategy_candidates.saving_options.length ? (
                  <SavingTable options={run.strategy_candidates.saving_options} />
                ) : null}
              </Section>
            ) : null}

            {run.validation_report ? (
              <Section id="critic" title="What the critic found">
                <p className={styles.verdict} data-passed={run.validation_report.passed ? "" : undefined}>
                  <Tag kind={run.validation_report.passed ? "confirmed" : "alert"}>
                    {run.validation_report.passed ? "Passed" : "Not passed"}
                  </Tag>{" "}
                  {run.validation_report.issues.length
                    ? `${run.validation_report.issues.length} finding${run.validation_report.issues.length === 1 ? "" : "s"}.`
                    : "No findings."}
                  {run.validation_report.revision_requested ? (
                    <>
                      {" "}
                      <Tag kind="provisional">Revision requested</Tag>
                    </>
                  ) : null}
                </p>
                {run.validation_report.issues.length ? (
                  <ul className={styles.issues}>
                    {run.validation_report.issues.map((issue, index) => (
                      <li key={`${issue.type}-${index}`}>
                        <span className={styles.issueType}>{ISSUE_LABEL[issue.type]}</span>
                        <span>{issue.detail}</span>
                        {issue.agent_to_rerun ? (
                          <span className={styles.issueAgent}>Asks {AGENT_LABEL[issue.agent_to_rerun]} to run again.</span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </Section>
            ) : null}

            {run.data_quality_report || run.market_research ? (
              <Section id="data" title="The data behind it">
                {run.data_quality_report ? (
                  <p className={styles.verdict}>
                    <Tag kind={run.data_quality_report.passed ? "confirmed" : "alert"}>
                      Quality gate {run.data_quality_report.passed ? "passed" : "failed"}
                    </Tag>
                  </p>
                ) : null}
                <ul className={styles.notes}>
                  {[
                    ...(run.data_quality_report?.licence_notes ?? []),
                    ...(run.data_quality_report?.stale_series.map((s) => `Out of date: ${s}`) ?? []),
                    ...(run.data_quality_report?.missing_values.map((s) => `Missing: ${s}`) ?? []),
                    ...(run.market_research?.coverage_gaps ?? []),
                    ...(run.fundamental_analysis?.coverage_gaps ?? []),
                    ...(news?.status === "unavailable"
                      ? ["News and sentiment: unavailable for this run, so no headlines were scored."]
                      : []),
                  ]
                    .filter((line, index, all) => all.indexOf(line) === index)
                    .map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                </ul>
                {news?.status === "ok" && news.items.length ? (
                  <div className={styles.headlines}>
                    <h3 className={styles.subTitle}>Headlines scored for sentiment</h3>
                    <p className={styles.muted}>
                      One piece of evidence, never a buy or sell signal. Each score is how the scorer
                      named in its evidence record reads the headline.
                    </p>
                    <ul className={styles.notes}>
                      {news.items.map((item, index) => (
                        <li key={`${item.url ?? item.headline}-${index}`}>
                          {item.url ? (
                            <a href={item.url} target="_blank" rel="noreferrer">
                              {item.headline}
                            </a>
                          ) : (
                            item.headline
                          )}{" "}
                          <span className={styles.muted}>
                            {item.label}, score <span className="num">{item.score.toFixed(2)}</span>
                            {item.published_at ? `, ${formatUtc(item.published_at)}` : ""}
                          </span>
                        </li>
                      ))}
                    </ul>
                    <NewsDataCredit />
                  </div>
                ) : null}
              </Section>
            ) : null}

            <Section id="evidence" title="Evidence">
              <p>
                <Link href="/evidence" className={styles.secondaryLink}>
                  See every record on the Evidence page
                </Link>
              </p>
              {evidence.length ? (
                <ul className={styles.evidenceList}>
                  {evidence.map((record) => (
                    <li key={record.source_id}>
                      <p className={styles.evidenceName}>{record.source_name}</p>
                      <p className={styles.evidenceClaim}>{record.claim}</p>
                      <p className={styles.evidenceMeta}>
                        {record.publisher}. Retrieved {formatUtc(record.retrieved_at)}.{" "}
                        {record.url ? (
                          <a href={record.url} target="_blank" rel="noreferrer">
                            Open the source
                          </a>
                        ) : (
                          "No link: produced by Nexora."
                        )}
                      </p>
                      {isNewsEvidence(record) ? <NewsDataCredit /> : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className={styles.muted}>No evidence records were returned for this run yet.</p>
              )}
            </Section>
          </div>

          <aside className={styles.rail} aria-label="Decision">
            <DecisionPanel run={run} onDecided={setDecided} />
          </aside>
        </div>
      ) : poll.loading ? (
        <div className={styles.loading} role="status">
          <span className="visually-hidden">Loading the run</span>
          <span aria-hidden="true" />
          <span aria-hidden="true" />
        </div>
      ) : null}
    </Reveal>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section className={styles.section} aria-labelledby={`${id}-title`} data-reveal="up">
      <h2 id={`${id}-title`} className={styles.sectionTitle}>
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

function Figure({
  label,
  value,
  note,
  evidence,
}: {
  label: string;
  value: string;
  note?: string;
  /** The figure's own evidence, when the run returned a record for it. */
  evidence?: EvidenceDetail;
}) {
  return (
    <div className={styles.figure}>
      <dt>{label}</dt>
      <dd className={`${styles.figureValue} num`}>{value}</dd>
      {note ? <dd className={styles.figureNote}>{note}</dd> : null}
      {evidence ? (
        <dd>
          <EvidenceReference subject={label.toLowerCase()} detail={evidence} />
        </dd>
      ) : null}
    </div>
  );
}
