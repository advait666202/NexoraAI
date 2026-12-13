/**
 * Wording for each goal type (Goal.goal_type in apps/api/nexora/schemas/goal.py). The type
 * frames the questions and labels only: it never changes a figure, and nothing here suggests
 * an amount or a horizon. Suggestions may only come from the engine or the API.
 */

import type { GoalType } from "./api/types";

export interface GoalTypeCopy {
  /** Option card title, e.g. "Retirement". */
  label: string;
  /** One line under the title on the option card. */
  line: string;
  /** "A retirement goal", for the Dashboard statement. */
  statement: string;
  /** The amount question on Setup. */
  amountQuestion: string;
  /** Help under the amount field. */
  amountHelp: string;
  /** The horizon question on Setup. */
  horizonQuestion: string;
  /** Help under the horizon field. */
  horizonHelp: string;
  /** The position question on Setup. */
  positionQuestion: string;
  /** Help under the current savings field. */
  savingsHelp: string;
}

export const GOAL_TYPE_ORDER: GoalType[] = [
  "retirement",
  "education",
  "investments",
  "business_expansion",
  "emergency_fund",
  "equipment_purchase",
];

export const GOAL_TYPES: Record<GoalType, GoalTypeCopy> = {
  retirement: {
    label: "Retirement",
    line: "Savings for life after work.",
    statement: "A retirement goal",
    amountQuestion: "How much do you want for retirement?",
    amountHelp: "The amount you want saved by the time you retire, in today's money.",
    horizonQuestion: "How many years until you retire?",
    horizonHelp: "Or type the whole years until you retire, from 1 to 50.",
    positionQuestion: "What have you put aside for retirement so far?",
    savingsHelp: "Already invested for retirement. Leave empty for 0.",
  },
  education: {
    label: "Education",
    line: "Paying for studies, yours or a family member's.",
    statement: "An education goal",
    amountQuestion: "How much do you want to have for the studies?",
    amountHelp: "The total you want available for the studies, in today's money.",
    horizonQuestion: "How many years until the money is needed?",
    horizonHelp: "Or type the whole years until the studies are paid for, from 1 to 50.",
    positionQuestion: "What have you put aside for the studies so far?",
    savingsHelp: "Already invested for the studies. Leave empty for 0.",
  },
  investments: {
    label: "Investments",
    line: "Growing your money toward a target amount.",
    statement: "An investment goal",
    amountQuestion: "What amount do you want your investments to reach?",
    amountHelp: "The amount you want to reach, in today's money.",
    horizonQuestion: "How many years can you invest?",
    horizonHelp: "Or type whole years, from 1 to 50.",
    positionQuestion: "Where are your investments today?",
    savingsHelp: "Already invested. Leave empty for 0.",
  },
  business_expansion: {
    label: "Business expansion",
    line: "Funding growth for a business you run.",
    statement: "A business expansion goal",
    amountQuestion: "How much do you want to have for the expansion?",
    amountHelp: "The amount you want available for the expansion, in today's money.",
    horizonQuestion: "How many years until you expand?",
    horizonHelp: "Or type the whole years until the money is needed, from 1 to 50.",
    positionQuestion: "What have you put aside for the expansion so far?",
    savingsHelp: "Already invested for the expansion. Leave empty for 0.",
  },
  emergency_fund: {
    label: "Emergency fund",
    line: "A reserve for the unexpected.",
    statement: "An emergency fund goal",
    amountQuestion: "How large do you want your emergency fund to be?",
    amountHelp: "The reserve you want to hold, in today's money.",
    horizonQuestion: "How many years do you want to build it over?",
    horizonHelp: "Or type whole years, from 1 to 50.",
    positionQuestion: "What is in your emergency fund today?",
    savingsHelp: "Already set aside for emergencies. Leave empty for 0.",
  },
  equipment_purchase: {
    label: "Equipment purchase",
    line: "Saving for a large purchase, such as machinery or a vehicle.",
    statement: "An equipment purchase goal",
    amountQuestion: "How much do you want to have for the equipment?",
    amountHelp: "The amount you want available for the purchase, in today's money.",
    horizonQuestion: "How many years until you buy it?",
    horizonHelp: "Or type the whole years until you buy it, from 1 to 50.",
    positionQuestion: "What have you put aside for the purchase so far?",
    savingsHelp: "Already invested for the purchase. Leave empty for 0.",
  },
};

/** Generic wording, used until a type is chosen. */
export const GENERIC_COPY: Pick<
  GoalTypeCopy,
  "amountQuestion" | "amountHelp" | "horizonQuestion" | "horizonHelp" | "positionQuestion" | "savingsHelp"
> = {
  amountQuestion: "What is your savings goal?",
  amountHelp: "The amount you want to reach, in today's money.",
  horizonQuestion: "How many years can you invest?",
  horizonHelp: "Or type whole years, from 1 to 50.",
  positionQuestion: "Where are you today?",
  savingsHelp: "Already invested. Leave empty for 0.",
};

export function goalTypeCopy(type: GoalType | "" | null | undefined) {
  return type ? GOAL_TYPES[type] : { ...GENERIC_COPY, label: "", line: "", statement: "A goal" };
}
