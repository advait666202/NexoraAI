import type { Evidence, RunState, Stage } from "@/lib/api/types";
import { WORKFLOW, type WorkflowStage } from "@/lib/workflow";

/**
 * What the Analysis page may say about each workflow step, from GET /runs/{run_id} alone.
 *
 * - While the run moves, a step's state follows the documented Stage order.
 * - Before the run has been read, nothing is claimed: every step is "Not read yet".
 * - After a failure, the API reports no per-step status (PART_A_HANDOFF.md, A4), so a step is
 *   described only by the outputs the run actually holds, never as "Not started".
 */

/** The documented Stage order (RunState.stage in nexora/schemas/run.py). */
const ORDER: Stage[] = [
  "queued",
  "profiling",
  "research",
  "quality_gate",
  "risk",
  "portfolio",
  "critic",
  "awaiting_approval",
  "report",
  "completed",
];

export type StepState =
  | "finished"
  | "running"
  | "waiting"
  | "pending"
  | "unknown"
  | "returned"
  | "partial"
  | "none";

export const STEP_LABEL: Record<StepState, string> = {
  finished: "Finished",
  running: "Running",
  waiting: "Waiting for you",
  pending: "Not started",
  unknown: "Not read yet",
  returned: "Output returned",
  partial: "Some outputs returned",
  none: "No output",
};

export interface StepOutput {
  field: keyof RunState;
  /** The schema name, as nexora/schemas calls it. */
  label: string;
}

/**
 * The RunState fields each step writes, keyed by the step's icon
 * (apps/api/nexora/orchestrator/graph.py: the risk node writes RiskMetrics and the plan's
 * MonteCarloResult; the human review node writes Approval). The report step writes no
 * RunState field: its output is GET /runs/{run_id}/report.
 */
export const STEP_OUTPUTS: Record<string, StepOutput[]> = {
  intake: [{ field: "goal", label: "Goal" }],
  profiling: [{ field: "investor_profile", label: "InvestorProfile" }],
  research: [
    { field: "market_research", label: "MarketResearch" },
    { field: "fundamental_analysis", label: "FundamentalAnalysis" },
    { field: "sentiment_evidence", label: "SentimentEvidence" },
  ],
  quality_gate: [{ field: "data_quality_report", label: "DataQualityReport" }],
  risk: [
    { field: "risk_metrics", label: "RiskMetrics" },
    { field: "monte_carlo_result", label: "MonteCarloResult" },
  ],
  portfolio: [{ field: "strategy_candidates", label: "StrategyCandidates" }],
  critic: [{ field: "validation_report", label: "ValidationReport" }],
  approval: [{ field: "approval", label: "Approval" }],
  report: [],
};

/** Where a stage sits in the order; "changes requested" is the review step. */
function orderIndex(stage: Stage): number {
  if (stage === "changes_requested") return ORDER.indexOf("awaiting_approval");
  return ORDER.indexOf(stage);
}

/** A step's state from the stage the API reports, for a run that has not failed. */
export function stageState(
  stepStages: Stage[],
  current: Stage,
): "finished" | "running" | "waiting" | "pending" {
  const here = orderIndex(current);
  const first = Math.min(...stepStages.map(orderIndex));
  const last = Math.max(...stepStages.map(orderIndex));
  if (current === "completed" || here > last) return "finished";
  if (here >= first && here <= last) {
    return current === "awaiting_approval" || current === "changes_requested"
      ? "waiting"
      : "running";
  }
  return "pending";
}

/** A failed run: what the run holds for these fields, and nothing more. */
export function outputState(
  fields: (keyof RunState)[],
  run: RunState,
): "returned" | "partial" | "none" {
  const held = fields.filter((field) => Boolean(run[field])).length;
  if (held === 0) return "none";
  return held === fields.length ? "returned" : "partial";
}

export function stepState(step: WorkflowStage, run: RunState | null): StepState {
  if (!run) return "unknown";
  if (run.stage === "failed") {
    return outputState(
      (STEP_OUTPUTS[step.icon] ?? []).map(({ field }) => field),
      run,
    );
  }
  return stageState(step.stages, run.stage);
}

/** An agent card's state: one stage and one output field. */
export function agentState(
  stage: Stage,
  field: keyof RunState,
  run: RunState | null,
): StepState {
  if (!run) return "unknown";
  if (run.stage === "failed") return outputState([field], run);
  const state = stageState([stage], run.stage);
  // An agent has finished its part once the run waits for review.
  return state === "waiting" ? "finished" : state;
}

/** The step the API's stage belongs to; the first step when it belongs to none. */
export function currentStepIndex(run: RunState | null): number {
  if (!run) return 0;
  return Math.max(
    0,
    WORKFLOW.findIndex((step) => step.stages.includes(run.stage)),
  );
}

/**
 * The step the detail panel opens on. While the run moves, the current step. After a failure,
 * the first step whose outputs are not all in the run: that is where the returned outputs
 * end, which the panel states as such, not as the cause of the failure.
 */
export function defaultStepIndex(run: RunState | null): number {
  if (!run) return 0;
  if (run.stage !== "failed") return currentStepIndex(run);
  const gap = WORKFLOW.findIndex((step) => stepState(step, run) !== "returned");
  return gap === -1 ? 0 : gap;
}

/** Evidence records held in the outputs of one step. */
export function stepEvidence(icon: string, run: RunState | null): Evidence[] {
  if (!run) return [];
  switch (icon) {
    case "research":
      return [
        ...(run.market_research?.evidence ?? []),
        ...(run.fundamental_analysis?.evidence ?? []),
        ...(run.sentiment_evidence?.evidence ?? []),
      ];
    case "risk":
      return run.risk_metrics?.volatility_model?.evidence ?? [];
    default:
      return [];
  }
}
