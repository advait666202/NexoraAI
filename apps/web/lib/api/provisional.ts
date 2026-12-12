/**
 * PROVISIONAL response shapes.
 *
 * docs/api-examples.md has no example yet for these routes, and the shared schemas
 * do not define their responses. These stand-ins let the screens be built on mock data.
 * Each one is listed in PART_A_HANDOFF.md as a [for A] request. When Advait publishes
 * the real shape, change it here and in the mock adapter only: screens read these
 * types through lib/api/client.ts and never depend on how they are produced.
 *
 * Field names follow the engine functions in apps/api/nexora/engine/tvm.py and the
 * MonteCarloResult schema, so the real response is likely to be close.
 */

import type { Goal } from "./types";

/** Assumptions the engine used for one preview. Rates are decimals. */
export interface PreviewAssumptions {
  /** Expected annual return, compounded monthly (0.08 = 8% a year). */
  annual_rate: number;
  /** Annual inflation, compounded yearly (0.03 = 3% a year). */
  inflation: number;
  /** Annual volatility used by the simulation (0.15 = 15% a year). */
  volatility: number;
}

/** Response of POST /api/v1/plan/preview. PROVISIONAL: see PART_A_HANDOFF.md, request A1. */
export interface PlanPreview {
  /** The goal these figures were computed for, echoed back by the API. */
  goal: Goal;
  assumptions: PreviewAssumptions;
  /** Nominal value of the plan at the horizon, in AED (engine.future_value). */
  future_value: number;
  /** future_value in today's money, in AED (engine.real_value). */
  real_value: number;
  /** Monthly saving that reaches the goal in today's money, in AED (engine.required_monthly_saving). */
  required_monthly_saving: number;
  /**
   * Share of simulated paths that reach the goal in today's money, 0 to 1
   * (MonteCarloResult.p_goal_real). The full MonteCarloResult may be returned instead;
   * the Setup screen only needs this figure.
   */
  p_goal_real: number;
}

/** Response of POST /api/v1/runs. Section 7 says it "Returns run_id". PROVISIONAL: request A2. */
export interface StartRunResponse {
  run_id: string;
}
