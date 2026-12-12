import type { Stage } from "./api/types";

/** Plain-language names for the RunState.stage values in the schema. */
export const STAGE_LABEL: Record<Stage, string> = {
  queued: "Queued",
  profiling: "Interpreting the goal",
  research: "Gathering evidence",
  quality_gate: "Checking data quality",
  risk: "Testing risk",
  portfolio: "Building plan options",
  critic: "Independent critique",
  awaiting_approval: "Waiting for your review",
  report: "Preparing the report",
  completed: "Completed",
  changes_requested: "Changes requested",
  failed: "Failed",
};
