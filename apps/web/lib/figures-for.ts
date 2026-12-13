/**
 * Which goal a set of preview figures belongs to. The API echoes the goal it computed the
 * figures for; this compares that echo with the person's goal. It never computes a figure,
 * and nothing here fills a gap with numbers: when the figures belong to another goal, the
 * screens say so and name both goals.
 *
 * - your-goal     the figures were returned for the goal the person set up.
 * - example-goal  mock mode only: the mock adapter has figures for one example goal (the
 *                 base case in docs/Nexora_AI_Tech_Stack.md, section 6.1) and the person's
 *                 goal is different.
 * - other-goal    real API: the figures on screen were returned for earlier inputs and are
 *                 kept while a new answer loads, or after asking again failed.
 */

import { USE_MOCKS } from "./api/mode";
import type { Goal } from "./api/types";
import { sameGoal } from "./goal-form";

export type FiguresFor = "your-goal" | "example-goal" | "other-goal";

export function figuresFor(figuresGoal: Goal, currentGoal: Goal | null): FiguresFor {
  if (currentGoal && sameGoal(figuresGoal, currentGoal)) return "your-goal";
  return USE_MOCKS ? "example-goal" : "other-goal";
}

/** How a sentence names the goal the figures belong to: "against {noun}". */
export const GOAL_NOUN: Record<FiguresFor, string> = {
  "your-goal": "your goal",
  "example-goal": "the example goal",
  "other-goal": "your earlier goal",
};

/** How a label names that goal at the start of a phrase: "{name} 1,000,000". */
export const GOAL_NAME: Record<FiguresFor, string> = {
  "your-goal": "Goal",
  "example-goal": "Example goal",
  "other-goal": "Earlier goal",
};

/** The input column of the provenance map: whose inputs fed the figures. */
export const INPUTS_TITLE: Record<FiguresFor, string> = {
  "your-goal": "Your inputs",
  "example-goal": "Example inputs",
  "other-goal": "Earlier inputs",
};
