"use client";

import Link from "next/link";
import { useState } from "react";
import { DotField } from "@/components/dots/dot-field";
import { stageIcons } from "@/components/dots/shapes";
import { Reveal } from "@/components/motion/reveal";
import { SplitWords } from "@/components/motion/split-words";
import { Tag } from "@/components/tag";
import { USE_MOCKS } from "@/lib/api/mode";
import type { RunState, Stage } from "@/lib/api/types";
import { usePlan } from "@/lib/plan-context";
import { STAGE_LABEL } from "@/lib/stages";
import { AGENTS, WORKFLOW } from "@/lib/workflow";
import { StepDetail } from "./step-detail";
import {
  STEP_LABEL,
  agentState,
  currentStepIndex,
  defaultStepIndex,
  stepState,
} from "./step-status";
import { useRunPolling } from "./use-run-polling";
import styles from "../analysis.module.css";

/** Which RunState field each agent writes (nexora/schemas/run.py). */
const AGENT_OUTPUT: Record<string, { stage: Stage; field: keyof RunState }> = {
  InvestorProfile: { stage: "profiling", field: "investor_profile" },
  MarketResearch: { stage: "research", field: "market_research" },
  FundamentalAnalysis: { stage: "research", field: "fundamental_analysis" },
  SentimentEvidence: { stage: "research", field: "sentiment_evidence" },
  RiskMetrics: { stage: "risk", field: "risk_metrics" },
  StrategyCandidates: { stage: "portfolio", field: "strategy_candidates" },
  ValidationReport: { stage: "critic", field: "validation_report" },
};

const STATE_FIELDS: { field: keyof RunState; label: string }[] = [
  { field: "goal", label: "Goal" },
  { field: "investor_profile", label: "InvestorProfile" },
  { field: "market_research", label: "MarketResearch" },
  { field: "fundamental_analysis", label: "FundamentalAnalysis" },
  { field: "sentiment_evidence", label: "SentimentEvidence" },
  { field: "data_quality_report", label: "DataQualityReport" },
  { field: "risk_metrics", label: "RiskMetrics" },
  { field: "monte_carlo_result", label: "MonteCarloResult" },
  { field: "strategy_candidates", label: "StrategyCandidates" },
  { field: "validation_report", label: "ValidationReport" },
  { field: "approval", label: "Approval" },
];

/**
 * Analysis progress (design-spec 7.3, on the agent workflow). Everything shown comes from
 * GET /runs/{run_id}: the stage, the revision count, which outputs exist, and the checks the
 * backend reports. No percentage, no invented activity, no inferred pass.
 */
export function AnalysisView() {
  const { runId } = usePlan();
  const { run, error, loading } = useRunPolling(runId);
  // The step the person picked, for this run only; until then the panel follows the run.
  const [picked, setPicked] = useState<{ runId: string; index: number } | null>(null);

  if (!runId) {
    return (
      <div className={styles.page}>
        <header className={styles.header}>
          <h1 className={styles.title}>Analysis</h1>
        </header>
        <div className={styles.empty}>
          <p className={styles.emptyLead}>No analysis is running.</p>
          <p className={styles.muted}>
            An analysis starts when you set up your goal and choose Start
            analysis. Its progress appears here, step by step.
          </p>
          <Link href="/setup" className={styles.primary}>
            Set up your goal <span aria-hidden="true">→</span>
          </Link>
        </div>
      </div>
    );
  }

  const stage = run?.stage ?? "queued";
  const stepIndex = currentStepIndex(run);
  const step = WORKFLOW[stepIndex];
  const selectedIndex =
    picked && picked.runId === runId ? picked.index : defaultStepIndex(run);
  const selected = WORKFLOW[selectedIndex];
  // A first read that failed: there is no earlier state to keep on screen.
  const unread = !run && Boolean(error);

  return (
    <Reveal className={styles.page}>
      <header className={styles.header}>
        <div className={styles.headerText}>
          <h1 className={styles.title} data-reveal="words">
            <SplitWords text="Analysis" />
          </h1>
          {loading ? (
            <p className={styles.statement} role="status">
              Reading the run…
            </p>
          ) : run ? (
            <p className={styles.statement} aria-live="polite">
              {/* Keyed on the stage, so each new stage swaps in visibly. */}
              <span key={stage} className={styles.statementSwap}>
                {stage === "failed" ? (
                  <>The analysis stopped.</>
                ) : stage === "completed" ? (
                  <>The analysis is complete.</>
                ) : (
                  <>
                    Step <span className="num">{stepIndex + 1}</span> of{" "}
                    <span className="num">{WORKFLOW.length}</span>:{" "}
                    <strong>{step.title}</strong>
                  </>
                )}
              </span>
            </p>
          ) : unread ? (
            <p className={styles.statement}>The run could not be read.</p>
          ) : null}
          <dl className={styles.meta}>
            <div>
              <dt>Run ID</dt>
              <dd className="mono">{runId}</dd>
            </div>
            {run ? (
              <>
                <div>
                  <dt>Status from the API</dt>
                  <dd>{STAGE_LABEL[stage]}</dd>
                </div>
                <div>
                  <dt>Revisions</dt>
                  <dd className="num">{run.revision_count} of 1</dd>
                </div>
              </>
            ) : null}
          </dl>
          {USE_MOCKS ? (
            <p className={styles.note}>
              <Tag kind="provisional">Mock run</Tag> Stages advance on a timer
              and no agent outputs are returned. Real runs report both from the
              API.
            </p>
          ) : null}
          {error ? (
            <p className={styles.note} role="alert">
              {run ? (
                <>
                  <Tag kind="alert">Update failed</Tag> {error.message} The
                  last known state stays on screen while Nexora keeps trying.
                </>
              ) : (
                <>
                  <Tag kind="alert">Not read</Tag> {error.message} Nothing
                  about this run is shown until it can be read. Nexora keeps
                  trying.
                </>
              )}
            </p>
          ) : null}
        </div>
        <div className={styles.headerVisual}>
          <DotField
            shape={stageIcons[step.icon]}
            shapeKey={`${step.icon}-${stage}`}
            cell={9}
            intro="converge"
            introDuration={1.3}
            interactive
          />
        </div>
      </header>

      {run?.stage === "failed" ? (
        <div className={styles.failed} role="alert">
          <p>
            <Tag kind="alert">Failed</Tag>{" "}
            {run.error ?? "The API reported a failure without a reason."}
          </p>
          <p className={styles.muted}>
            Completed evidence stays available on the Dashboard.
          </p>
        </div>
      ) : null}

      <section className={styles.section} aria-labelledby="steps-title">
        <h2 id="steps-title" className={styles.sectionTitle}>
          The nine steps
        </h2>
        <p className={styles.muted}>
          Select a step to see what it returned.
        </p>
        <ol className={styles.track} data-reveal="items">
          {WORKFLOW.map((item, index) => {
            const state = stepState(item, run);
            const isSelected = index === selectedIndex;
            const isCurrent =
              Boolean(run) &&
              run?.stage !== "failed" &&
              run?.stage !== "completed" &&
              index === stepIndex;
            return (
              <li
                key={item.title}
                className={styles.trackStep}
                data-state={state}
                data-selected={isSelected ? "" : undefined}
                aria-current={isCurrent ? "step" : undefined}
                data-item=""
              >
                <span className={styles.trackBar} aria-hidden="true">
                  <span />
                </span>
                <p className={styles.trackNumber}>
                  <span className="num">{index + 1}</span>
                </p>
                <h3 className={styles.trackTitle}>
                  <button
                    type="button"
                    className={styles.trackButton}
                    aria-pressed={isSelected}
                    aria-controls="step-detail"
                    onClick={() => setPicked({ runId, index })}
                  >
                    {item.title}
                  </button>
                </h3>
                <p className={styles.trackState}>
                  <span className={styles.trackMarker} aria-hidden="true" />
                  {STEP_LABEL[state]}
                </p>
              </li>
            );
          })}
        </ol>
        <StepDetail
          key={selectedIndex}
          step={selected}
          index={selectedIndex}
          total={WORKFLOW.length}
          state={stepState(selected, run)}
          run={run}
        />
      </section>

      <section className={styles.section} aria-labelledby="agents-title">
        <h2 id="agents-title" className={styles.sectionTitle}>
          Agents and their outputs
        </h2>
        <div className={styles.board}>
          <article className={styles.orchestrator} data-reveal="up">
            <p className={styles.cardGroup}>Orchestrator</p>
            <h3 className={styles.cardTitle}>LangGraph state graph</h3>
            <p className={styles.cardLine}>
              Runs each agent, merges its output into the shared state, enforces
              the quality gate and allows at most one revision.
            </p>
            <dl className={styles.checks}>
              <div>
                <dt>Quality gate</dt>
                <dd>
                  {run?.data_quality_report ? (
                    run.data_quality_report.passed ? (
                      <Tag kind="confirmed">Passed</Tag>
                    ) : (
                      <Tag kind="alert">Failed</Tag>
                    )
                  ) : (
                    <Tag kind="model">No report yet</Tag>
                  )}
                </dd>
              </div>
              <div>
                <dt>Validation</dt>
                <dd>
                  {run?.validation_report ? (
                    run.validation_report.passed ? (
                      <Tag kind="confirmed">Passed</Tag>
                    ) : (
                      <Tag kind="alert">Not passed</Tag>
                    )
                  ) : (
                    <Tag kind="model">No report yet</Tag>
                  )}
                </dd>
              </div>
            </dl>
          </article>
          <ul className={styles.agentGrid} data-reveal="items">
            {AGENTS.map((agent) => {
              const link = AGENT_OUTPUT[agent.output];
              const state = agentState(link.stage, link.field, run);
              const returned = Boolean(run && run[link.field]);
              return (
                <li
                  key={agent.name}
                  className={styles.agent}
                  data-state={state}
                  data-item=""
                >
                  <p className={styles.cardGroup}>{agent.group}</p>
                  <h3 className={styles.cardTitle}>{agent.name}</h3>
                  <p className={styles.trackState}>
                    <span className={styles.trackMarker} aria-hidden="true" />
                    {STEP_LABEL[state]}
                  </p>
                  <p className={styles.output}>
                    <code className="mono">{agent.output}</code>{" "}
                    {!run ? (
                      <Tag kind="provisional">Not read yet</Tag>
                    ) : returned ? (
                      <Tag kind="evidence">Returned</Tag>
                    ) : (
                      <Tag kind="model">
                        {run.stage === "failed" ? "Not returned" : "Not returned yet"}
                      </Tag>
                    )}
                  </p>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="state-title">
        <h2 id="state-title" className={styles.sectionTitle}>
          Shared state
        </h2>
        <p className={styles.muted}>
          The parts of the run the API has filled in so far. Nothing is shown
          before it exists.
        </p>
        <ul className={styles.stateList} data-reveal="items">
          {STATE_FIELDS.map(({ field, label }) => {
            const filled = Boolean(run && run[field]);
            return (
              <li
                key={field}
                data-filled={filled ? "" : undefined}
                data-item=""
              >
                <code className="mono">{label}</code>
                <span>{!run ? "Not read yet" : filled ? "Filled" : "Empty"}</span>
              </li>
            );
          })}
        </ul>
      </section>

      {run &&
      (run.stage === "awaiting_approval" ||
        run.stage === "changes_requested") ? (
        <section className={styles.nextAction} aria-labelledby="next-title">
          <h2 id="next-title" className={styles.sectionTitle}>
            {run.stage === "awaiting_approval"
              ? "Your review is next"
              : "Changes requested"}
          </h2>
          <p className={styles.muted}>
            The run has paused for a person. Nothing is approved until you
            approve it, and nothing is ever traded.
          </p>
          <Link href="/review" className={styles.primary}>
            Open your review <span aria-hidden="true">→</span>
          </Link>
        </section>
      ) : null}
    </Reveal>
  );
}
