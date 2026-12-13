/**
 * Suggested questions for the advisor panel, grouped by topic and by goal type. Questions
 * only: the answers come from the API, and none of these asks for a security, a trade or a
 * promise, which the assistant declines. Each one is worded so the API's topic router sends
 * it to the matching tools (apps/api/nexora/assistant/router.py; the API tests list them).
 */

import type { GoalType } from "./api/types";

export interface SuggestionGroup {
  topic: string;
  questions: string[];
}

export const TOPIC_SUGGESTIONS: SuggestionGroup[] = [
  {
    topic: "Goals",
    questions: ["What are my chances of reaching my goal?", "Why is my chance lower in today's money?"],
  },
  {
    topic: "Invest or wait",
    questions: [
      "Should I invest now or phase in?",
      "What happens if I wait a year before investing?",
      "Should I build a cash reserve first?",
    ],
  },
  {
    topic: "TVM",
    questions: [
      "How much would I need to save each month?",
      "What return would my goal need?",
      "How long until my balance reaches the goal?",
    ],
  },
  {
    topic: "Datasets",
    questions: ["What data does Nexora use?", "Where do these figures come from?"],
  },
  {
    topic: "News",
    questions: ["Is there any news about the market?"],
  },
  {
    topic: "Agent evaluations",
    questions: ["How did the agents review my plan?", "What did the critic check?"],
  },
];

export const GOAL_TYPE_SUGGESTIONS: Record<GoalType, string[]> = {
  retirement: [
    "What are my chances of retiring with this amount?",
    "How long until my balance reaches my retirement goal?",
  ],
  education: [
    "How much would I need to save each month for the fees?",
    "What return would my education goal need?",
  ],
  investments: [
    "Should I invest it all now or in stages?",
    "What are my chances of reaching my investment goal?",
  ],
  business_expansion: [
    "How much would I need to save each month for the expansion?",
    "What happens if I wait a year before investing?",
  ],
  emergency_fund: [
    "Should I build a cash reserve first?",
    "How long until my emergency fund is complete?",
  ],
  equipment_purchase: [
    "How long until I can afford the equipment?",
    "How much would I need to save each month?",
  ],
};
