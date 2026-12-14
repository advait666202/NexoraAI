/**
 * The agent workflow, from Zedan's Nexora_AI_Agent_Workflow.html and the tech stack
 * (sections 1, 6 and 7). Content only: stage names, roles and outputs. Data sources say what
 * the API actually uses today (docs/data-sources.md): DFM General Index closes from a file, World
 * Bank inflation, and NewsData.io headlines scored by FinBERT or VADER.
 */
import type { Stage } from "./api/types";

export interface WorkflowStage {
  /** Icon key in components/dots/shapes.ts stageIcons. */
  icon: string;
  title: string;
  line: string;
  /** The RunState.stage values this step covers. */
  stages: Stage[];
}

export const WORKFLOW: WorkflowStage[] = [
  {
    icon: "intake",
    title: "Goal intake",
    line: "You state the goal, the horizon, your savings and your risk comfort.",
    stages: ["queued"],
  },
  {
    icon: "profiling",
    title: "Investor profiling",
    line: "Your inputs are validated against the schema, and anything essential that is missing is flagged.",
    stages: ["profiling"],
  },
  {
    icon: "research",
    title: "Parallel research",
    line: "Market, fundamental and news agents gather evidence, each fact saved with its source and date.",
    stages: ["research"],
  },
  {
    icon: "quality_gate",
    title: "Quality gate",
    line: "Dates, currency, missing values and licence notes are checked before any analysis runs.",
    stages: ["quality_gate"],
  },
  {
    icon: "risk",
    title: "Risk analysis",
    line: "Volatility, drawdown and the goal probability are computed by the engine, never by a language model.",
    stages: ["risk"],
  },
  {
    icon: "portfolio",
    title: "Portfolio strategy",
    line: "Constrained allocation options are each tested against your goal, beside a simple benchmark.",
    stages: ["portfolio"],
  },
  {
    icon: "critic",
    title: "Validation and critique",
    line: "Every claim is checked against the evidence and the maths is re-checked. One revision may be requested.",
    stages: ["critic"],
  },
  {
    icon: "approval",
    title: "Your review",
    line: "The run pauses. You review the plan, the evidence and the assumptions, then approve or ask for changes.",
    stages: ["awaiting_approval", "changes_requested"],
  },
  {
    icon: "report",
    title: "Report",
    line: "A record of the plan with every figure's source and assumptions. Nothing is ever traded.",
    stages: ["report", "completed"],
  },
];

export interface Agent {
  name: string;
  group: string;
  role: string;
  /** The schema the agent returns (nexora/schemas). */
  output: string;
}

export const AGENTS: Agent[] = [
  {
    name: "Investor Profiling",
    group: "Intake",
    role: "Turns your inputs into a validated profile and the starting assumptions.",
    output: "InvestorProfile",
  },
  {
    name: "Market Research",
    group: "Research, in parallel",
    role: "Price history and UAE inflation, each with its date. The prices are DFM General Index daily closes downloaded from DFM: real, not live, with no ADX prices.",
    output: "MarketResearch",
  },
  {
    name: "Fundamental Research",
    group: "Research, in parallel",
    role: "Company facts from Bayanat (listing, sector, licence status, violations) where a dataset provides them, and a coverage gap where none does.",
    output: "FundamentalAnalysis",
  },
  {
    name: "News and Sentiment",
    group: "Research, in parallel",
    role: "Scores news headlines with FinBERT when it can be reached, otherwise with VADER, and names the scorer. One piece of evidence, never a buy or sell signal.",
    output: "SentimentEvidence",
  },
  {
    name: "Quantitative Risk",
    group: "Quantitative layer",
    role: "Volatility, drawdown, CVaR and the Monte Carlo goal probability.",
    output: "RiskMetrics",
  },
  {
    name: "Portfolio Strategy",
    group: "Quantitative layer",
    role: "Builds long-only allocation options that respect your exclusions and tests each one against the goal.",
    output: "StrategyCandidates",
  },
  {
    name: "Validation and Critic",
    group: "Validation",
    role: "Checks every claim against its evidence, re-checks the maths, and can ask for one revision.",
    output: "ValidationReport",
  },
];
