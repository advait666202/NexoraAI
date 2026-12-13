/**
 * Input validation for the goal form. It checks that each value can be sent as a Goal
 * (apps/api/nexora/schemas/goal.py); it never models money. The server validates again
 * and its answer wins.
 */

import type { Goal, GoalType, RiskLevel } from "./api/types";

export type GoalField =
  | "goal_type"
  | "target_amount"
  | "years"
  | "current_savings"
  | "monthly_saving"
  | "risk_comfort"
  | "exclusions";

export interface GoalFormValues {
  goal_type: GoalType | "";
  target_amount: string;
  years: string;
  current_savings: string;
  monthly_saving: string;
  risk_comfort: RiskLevel | "";
  exclusions: string;
}

export const EMPTY_GOAL_FORM: GoalFormValues = {
  goal_type: "",
  target_amount: "",
  years: "",
  current_savings: "",
  monthly_saving: "",
  risk_comfort: "",
  exclusions: "",
};

export type GoalErrors = Partial<Record<GoalField, string>>;

/** The form as it was for a goal Setup already accepted, so the person can edit it. */
export function goalToForm(goal: Goal): GoalFormValues {
  return {
    goal_type: goal.goal_type,
    target_amount: String(goal.target_amount),
    years: String(goal.years),
    current_savings: String(goal.current_savings),
    monthly_saving: String(goal.monthly_saving),
    risk_comfort: goal.risk_comfort,
    exclusions: goal.exclusions.join(", "),
  };
}

/** Accepts "1,000,000", "1 000 000" or "1000000". Returns null when not a finite number. */
function readNumber(raw: string): number | null {
  const cleaned = raw.replace(/[\s,]/g, "");
  if (cleaned === "" || !/^-?\d*\.?\d+$/.test(cleaned)) return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}

export function parseExclusions(raw: string): string[] {
  return raw
    .split(",")
    .map((item) => item.trim())
    .filter((item, index, all) => item !== "" && all.indexOf(item) === index);
}

export function validateGoal(values: GoalFormValues): { goal: Goal | null; errors: GoalErrors } {
  const errors: GoalErrors = {};

  if (values.goal_type === "") errors.goal_type = "Choose what you are planning for.";

  const target = readNumber(values.target_amount);
  if (values.target_amount.trim() === "") errors.target_amount = "Enter the amount you want to reach.";
  else if (target === null) errors.target_amount = "Enter a number, for example 1,000,000.";
  else if (target <= 0) errors.target_amount = "The goal must be more than 0.";

  const years = readNumber(values.years);
  if (values.years.trim() === "") errors.years = "Enter how many years you plan to invest.";
  else if (years === null || !Number.isInteger(years)) errors.years = "Enter whole years, for example 20.";
  else if (years < 1 || years > 50) errors.years = "Choose between 1 and 50 years.";

  // Optional in the schema: an empty field is sent as 0.
  const savings = values.current_savings.trim() === "" ? 0 : readNumber(values.current_savings);
  if (savings === null) errors.current_savings = "Enter a number, or leave it empty for 0.";
  else if (savings < 0) errors.current_savings = "Savings cannot be negative.";

  const monthly = values.monthly_saving.trim() === "" ? 0 : readNumber(values.monthly_saving);
  if (monthly === null) errors.monthly_saving = "Enter a number, or leave it empty for 0.";
  else if (monthly < 0) errors.monthly_saving = "The monthly amount cannot be negative.";

  if (values.risk_comfort === "") errors.risk_comfort = "Choose how much ups and downs you accept.";

  if (Object.keys(errors).length > 0) return { goal: null, errors };

  return {
    goal: {
      goal_type: values.goal_type as GoalType,
      target_amount: target as number,
      years: years as number,
      current_savings: savings as number,
      monthly_saving: monthly as number,
      risk_comfort: values.risk_comfort as RiskLevel,
      exclusions: parseExclusions(values.exclusions),
    },
    errors,
  };
}

/** True when two goals carry the same inputs. Used to tell whether figures are stale. */
export function sameGoal(a: Goal, b: Goal): boolean {
  const exclusions = (goal: Goal) => [...goal.exclusions].map((e) => e.toLowerCase()).sort().join("|");
  return (
    a.goal_type === b.goal_type &&
    a.target_amount === b.target_amount &&
    a.years === b.years &&
    a.current_savings === b.current_savings &&
    a.monthly_saving === b.monthly_saving &&
    a.risk_comfort === b.risk_comfort &&
    exclusions(a) === exclusions(b)
  );
}
