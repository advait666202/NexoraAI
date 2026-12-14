"use client";

import Link from "next/link";
import { NewsDataCredit } from "@/components/data-notes";
import { Tag } from "@/components/tag";
import type { RunState } from "@/lib/api/types";
import { formatAmount, formatUtc } from "@/lib/format";
import { goalTypeCopy } from "@/lib/goal-types";
import { ISSUE_LABEL, RISK_LABEL } from "@/lib/run-labels";
import { STAGE_LABEL } from "@/lib/stages";
import type { WorkflowStage } from "@/lib/workflow";
import {
  STEP_LABEL,
  STEP_OUTPUTS,
  stepEvidence,
  type StepState,
} from "./step-status";
import styles from "../analysis.module.css";

interface StepDetailProps {
  step: WorkflowStage;
  index: number;
  total: number;
  state: StepState;
  run: RunState | null;
}

/**
 * design-spec 7.3: selecting a step reveals what it returned, its outputs and its evidence,
 * beside the sequence rather than in place of it. Everything here is read from the run; a
 * part the API has not returned is named as missing and never filled in.
 */
export function StepDetail({ step, index, total, state, run }: StepDetailProps) {
  const outputs = STEP_OUTPUTS[step.icon] ?? [];
  const evidence = stepEvidence(step.icon, run);
  const failed = run?.stage === "failed";

  return (
    <section
      id="step-detail"
      className={styles.detail}
      aria-labelledby="step-detail-title"
      data-state={state}
    >
      <header className={styles.detailHead}>
        <p className={styles.cardGroup}>
          Step <span className="num">{index + 1}</span> of{" "}
          <span className="num">{total}</span>
        </p>
        <h3 id="step-detail-title" className={styles.detailTitle}>
          {step.title}
        </h3>
        <p className={styles.muted}>{step.line}</p>
      </header>

      <dl className={styles.detailFacts}>
        <div>
          <dt>Status</dt>
          <dd className={styles.trackState}>
            <span className={styles.trackMarker} aria-hidden="true" />
            {STEP_LABEL[state]}
          </dd>
        </div>
        <div>
          <dt>Stages the API reports for it</dt>
          <dd>{step.stages.map((stage) => STAGE_LABEL[stage]).join(", ")}</dd>
        </div>
      </dl>

      {failed ? (
        <p className={styles.note}>
          The API does not report which step failed. This shows only the
          outputs the run holds.
        </p>
      ) : null}

      <div className={styles.detailBlock}>
        <h4 className={styles.detailLabel}>What this step returns</h4>
        {outputs.length ? (
          <ul className={styles.detailOutputs}>
            {outputs.map(({ field, label }) => (
              <li key={field}>
                <code className="mono">{label}</code>
                {!run ? (
                  <Tag kind="provisional">Not read yet</Tag>
                ) : run[field] ? (
                  <Tag kind="evidence">Returned</Tag>
                ) : (
                  <Tag kind="model">
                    {failed ? "Not returned" : "Not returned yet"}
                  </Tag>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.muted}>
            The report, written once you approve the plan and read from the
            API on its own page.{" "}
            {run?.stage === "completed" ? (
              <Link href="/report">Open the report</Link>
            ) : null}
          </p>
        )}
      </div>

      {run ? <Returned icon={step.icon} run={run} /> : null}

      {evidence.length ? (
        <div className={styles.detailBlock}>
          <h4 className={styles.detailLabel}>Evidence</h4>
          <p className={styles.muted}>
            <span className="num">{evidence.length}</span> evidence record
            {evidence.length === 1 ? "" : "s"} saved with this step&apos;s
            outputs, each with its source and the time it was retrieved.{" "}
            <Link href="/evidence">Open the evidence</Link>
          </p>
        </div>
      ) : null}
    </section>
  );
}

/** The parts of a step's output worth reading here; figures stay on the Dashboard and Review. */
function Returned({ icon, run }: { icon: string; run: RunState }) {
  switch (icon) {
    case "intake":
      return (
        <Block title="The goal">
          <dl className={styles.detailFacts}>
            <Fact
              label="Planning for"
              value={goalTypeCopy(run.goal.goal_type)?.label ?? "Savings goal"}
            />
            <Fact
              label="Goal, today's money"
              value={`${formatAmount(run.goal.target_amount)} AED`}
              num
            />
            <Fact label="Horizon" value={`${run.goal.years} years`} num />
            <Fact
              label="Savings today"
              value={`${formatAmount(run.goal.current_savings)} AED`}
              num
            />
            <Fact
              label="Each month"
              value={`${formatAmount(run.goal.monthly_saving)} AED`}
              num
            />
            <Fact label="Risk comfort" value={RISK_LABEL[run.goal.risk_comfort]} />
          </dl>
          <p>
            <Tag kind="input">User-provided</Tag>
          </p>
        </Block>
      );

    case "profiling": {
      const profile = run.investor_profile;
      if (!profile) return null;
      return (
        <Block title="The profile">
          <dl className={styles.detailFacts}>
            <Fact label="Risk band" value={RISK_LABEL[profile.risk_band]} />
            <Fact label="Currency" value={profile.currency} />
          </dl>
          <Listing
            label="Essential inputs missing"
            items={profile.missing_fields}
            empty="None."
          />
        </Block>
      );
    }

    case "research": {
      const { market_research: market, fundamental_analysis: fundamental, sentiment_evidence: news } = run;
      if (!market && !fundamental && !news) return null;
      return (
        <Block title="What the research returned">
          <dl className={styles.detailFacts}>
            {market ? (
              <Fact
                label="Market Research"
                value={`${market.assets.length} price series, ${market.benchmarks.length} benchmark${market.benchmarks.length === 1 ? "" : "s"}`}
              />
            ) : null}
            {fundamental ? (
              <Fact
                label="Fundamental Research"
                value={`${fundamental.issuers.length} issuer${fundamental.issuers.length === 1 ? "" : "s"}`}
              />
            ) : null}
            {news ? (
              <Fact
                label="News and Sentiment"
                value={
                  news.status === "unavailable"
                    ? "Unavailable"
                    : `${news.items.length} item${news.items.length === 1 ? "" : "s"} scored`
                }
              />
            ) : null}
          </dl>
          {market ? (
            <Listing
              label="Market Research: coverage gaps"
              items={market.coverage_gaps}
              empty="None reported."
            />
          ) : null}
          {fundamental ? (
            <Listing
              label="Fundamental Research: coverage gaps"
              items={fundamental.coverage_gaps}
              empty="None reported."
            />
          ) : null}
          {news?.status === "ok" && news.items.length ? <NewsDataCredit /> : null}
        </Block>
      );
    }

    case "quality_gate": {
      const report = run.data_quality_report;
      if (!report) return null;
      return (
        <Block title="The quality gate">
          <p>
            {report.passed ? (
              <Tag kind="confirmed">Passed</Tag>
            ) : (
              <Tag kind="alert">Failed</Tag>
            )}
          </p>
          <Listing label="Stale series" items={report.stale_series} empty="None reported." />
          <Listing label="Missing values" items={report.missing_values} empty="None reported." />
          <Listing label="Currency issues" items={report.currency_issues} empty="None reported." />
          <Listing label="Licence notes" items={report.licence_notes} empty="None reported." />
        </Block>
      );
    }

    case "risk": {
      const risk = run.risk_metrics;
      if (!risk) return null;
      return (
        <Block title="The risk analysis">
          <dl className={styles.detailFacts}>
            <Fact
              label="Volatility model"
              value={risk.volatility_model?.model ?? "Not reported"}
            />
          </dl>
          {risk.fallback_note ? (
            <p className={styles.muted}>{risk.fallback_note}</p>
          ) : null}
          <p className={styles.muted}>
            The engine&apos;s figures, each with its evidence, are on the{" "}
            <Link href="/dashboard">Dashboard</Link>.
          </p>
        </Block>
      );
    }

    case "portfolio": {
      const strategy = run.strategy_candidates;
      if (!strategy) return null;
      return (
        <Block title="The plan options">
          <p className={styles.muted}>
            <span className="num">{strategy.options.length}</span> allocation
            option{strategy.options.length === 1 ? "" : "s"} and{" "}
            <span className="num">{strategy.saving_options.length}</span>{" "}
            saving option{strategy.saving_options.length === 1 ? "" : "s"},
            beside the benchmark. They are compared on the{" "}
            <Link href="/dashboard">Dashboard</Link>.
          </p>
          {strategy.fallback_note ? (
            <p className={styles.muted}>{strategy.fallback_note}</p>
          ) : null}
        </Block>
      );
    }

    case "critic": {
      const report = run.validation_report;
      if (!report) return null;
      return (
        <Block title="The critic's review">
          <p className={styles.detailTags}>
            {report.passed ? (
              <Tag kind="confirmed">Validation passed</Tag>
            ) : (
              <Tag kind="alert">Validation not passed</Tag>
            )}
            {report.revision_requested ? (
              <Tag kind="provisional">Revision requested</Tag>
            ) : null}
          </p>
          {report.issues.length ? (
            <ul className={styles.detailList}>
              {report.issues.map((issue, n) => (
                <li key={`${issue.type}-${n}`}>
                  <strong>{ISSUE_LABEL[issue.type]}.</strong> {issue.detail}
                </li>
              ))}
            </ul>
          ) : (
            <p className={styles.muted}>No issues reported.</p>
          )}
        </Block>
      );
    }

    case "approval": {
      const approval = run.approval;
      if (!approval) return null;
      return (
        <Block title="Your decision">
          <dl className={styles.detailFacts}>
            <Fact
              label="Decision"
              value={approval.decision === "approve" ? "Approved" : "Changes requested"}
            />
            <Fact
              label="Recorded"
              value={approval.decided_at ? formatUtc(approval.decided_at) : "Not given"}
            />
          </dl>
          {approval.note ? (
            <p className={styles.muted}>Note: {approval.note}</p>
          ) : null}
        </Block>
      );
    }

    default:
      return null;
  }
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className={styles.detailBlock}>
      <h4 className={styles.detailLabel}>{title}</h4>
      {children}
    </div>
  );
}

function Fact({ label, value, num }: { label: string; value: string; num?: boolean }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd className={num ? "num" : undefined}>{value}</dd>
    </div>
  );
}

function Listing({ label, items, empty }: { label: string; items: string[]; empty: string }) {
  return (
    <div className={styles.detailListing}>
      <p className={styles.detailSubLabel}>{label}</p>
      {items.length ? (
        <ul className={styles.detailList}>
          {items.map((item, n) => (
            <li key={`${item}-${n}`}>{item}</li>
          ))}
        </ul>
      ) : (
        <p className={styles.muted}>{empty}</p>
      )}
    </div>
  );
}
