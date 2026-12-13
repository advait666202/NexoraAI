/**
 * MOCK MODE ONLY. The base-case goal from docs/Nexora_AI_Tech_Stack.md section 6.1, used as
 * the Dashboard's plan when mocks are on and Setup has not been filled in this tab.
 * The base case does not state a risk comfort; "balanced" is an example input, not data.
 * Never read this when NEXT_PUBLIC_USE_MOCKS is not 1.
 */
import type { Goal } from "./types";

export const MOCK_EXAMPLE_GOAL: Goal = {
  target_amount: 1_000_000,
  years: 20,
  current_savings: 50_000,
  monthly_saving: 2_500,
  risk_comfort: "balanced",
  exclusions: [],
};
