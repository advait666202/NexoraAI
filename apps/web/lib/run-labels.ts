import type { AgentName, RunState, ValidationIssue } from "./api/types";

/** Plain-language names for values a run returns, shared by Analysis and Review. */

export const RISK_LABEL: Record<RunState["goal"]["risk_comfort"], string> = {
  cautious: "Cautious",
  balanced: "Balanced",
  bold: "Bold",
};

export const ISSUE_LABEL: Record<ValidationIssue["type"], string> = {
  missing_evidence: "Missing evidence",
  maths_mismatch: "Figures do not match",
  stale_data: "Out-of-date data",
  constraint_breach: "Constraint breached",
  critique: "Critique",
  other: "Note",
};

export const AGENT_LABEL: Record<AgentName, string> = {
  profiling: "Investor Profiling",
  market: "Market Research",
  fundamental: "Fundamental Research",
  news: "News and Sentiment",
  risk: "Quantitative Risk",
  portfolio: "Portfolio Strategy",
  critic: "Validation and Critic",
};
