/**
 * TypeScript mirror of the shared Pydantic contracts in apps/api/nexora/schemas/
 * (docs/Nexora_AI_Tech_Stack.md, section 6). Field names match the Python models exactly.
 *
 * Units, as the schemas define them:
 * - Money is in AED as a plain number (2500 = AED 2,500).
 * - Rates, returns, volatilities and weights are decimals (0.08 = 8%).
 * - Probabilities are between 0 and 1 (0.36 = 36%).
 * - Timestamps are ISO 8601 strings with a time zone (UTC); dates are YYYY-MM-DD.
 *
 * Do not add fields here that the schemas do not have. Anything the frontend needs that
 * is not in the contract goes into PART_A_HANDOFF.md, and any stand-in type lives in
 * provisional.ts, clearly marked.
 */

export type Currency = "AED";
export type RiskLevel = "cautious" | "balanced" | "bold";
/** What the money is for (schemas/common.py GoalType). Frames wording only; figures ignore it. */
export type GoalType =
  | "retirement"
  | "education"
  | "investments"
  | "business_expansion"
  | "emergency_fund"
  | "equipment_purchase";
export type AgentName =
  | "profiling"
  | "market"
  | "fundamental"
  | "news"
  | "risk"
  | "portfolio"
  | "critic";

/** ISO 8601 timestamp with a time zone, e.g. "2026-12-11T14:00:00Z". */
export type IsoDateTime = string;
/** Calendar date, e.g. "2026-12-11". */
export type IsoDate = string;

export interface Evidence {
  source_id: string;
  claim: string;
  source_name: string;
  publisher: string;
  resource_id: string | null;
  url: string | null;
  retrieved_at: IsoDateTime;
  data_date: IsoDate | null;
}

/** Body of POST /api/v1/runs and POST /api/v1/plan/preview. */
export interface Goal {
  goal_type: GoalType;
  target_amount: number;
  years: number;
  current_savings: number;
  monthly_saving: number;
  risk_comfort: RiskLevel;
  exclusions: string[];
}

export interface InvestorProfile {
  goal: Goal;
  risk_band: RiskLevel;
  volatility_assumption: number;
  currency: Currency;
  missing_fields: string[];
}

export interface PriceSeries {
  symbol: string;
  last_price: number;
  data_date: IsoDate;
  daily_returns: number[];
}

export interface MarketResearch {
  assets: PriceSeries[];
  benchmarks: PriceSeries[];
  inflation_rate: number | null;
  risk_free_rate: number | null;
  coverage_gaps: string[];
  evidence: Evidence[];
}

export interface Financials {
  fiscal_year: number;
  revenue: number | null;
  net_income: number | null;
  eps: number | null;
}

export interface IssuerFacts {
  name: string;
  sector: string | null;
  listing: string | null;
  licence_status: string | null;
  violations: string[];
  financials: Financials | null;
}

export interface FundamentalAnalysis {
  issuers: IssuerFacts[];
  coverage_gaps: string[];
  evidence: Evidence[];
}

export interface SentimentItem {
  headline: string;
  issuer: string | null;
  label: "positive" | "negative" | "neutral";
  score: number;
  url: string | null;
  published_at: IsoDateTime | null;
}

export interface SentimentEvidence {
  status: "ok" | "unavailable";
  items: SentimentItem[];
  evidence: Evidence[];
}

export interface DataQualityReport {
  passed: boolean;
  stale_series: string[];
  missing_values: string[];
  currency_issues: string[];
  licence_notes: string[];
}

export interface YearPercentiles {
  year: number;
  p10: number;
  p25: number;
  p50: number;
  p75: number;
  p90: number;
}

export interface MonteCarloResult {
  p_goal_nominal: number;
  p_goal_real: number;
  mean_real: number;
  median_real: number;
  percentiles_by_year: YearPercentiles[];
}

export interface RiskMetrics {
  annual_volatility: number;
  garch_volatility: number | null;
  volatility_used: number;
  max_drawdown: number;
  cvar_95: number;
  p_goal_nominal: number;
  p_goal_real: number;
  percentiles: YearPercentiles[];
  fallback_note: string | null;
}

export interface StrategyOption {
  name: string;
  weights: Record<string, number>;
  expected_return: number;
  volatility: number;
  p_goal_real: number;
  median_real_value: number;
}

export interface SavingOption {
  name: string;
  monthly_saving: number;
  years: number;
  p_goal_real: number;
}

export interface StrategyCandidates {
  options: StrategyOption[];
  saving_options: SavingOption[];
  benchmark: StrategyOption;
  fallback_note: string | null;
}

export interface ValidationIssue {
  type:
    | "missing_evidence"
    | "maths_mismatch"
    | "stale_data"
    | "constraint_breach"
    | "critique"
    | "other";
  detail: string;
  agent_to_rerun: AgentName | null;
}

export interface ValidationReport {
  passed: boolean;
  issues: ValidationIssue[];
  revision_requested: boolean;
}

export type Stage =
  | "queued"
  | "profiling"
  | "research"
  | "quality_gate"
  | "risk"
  | "portfolio"
  | "critic"
  | "awaiting_approval"
  | "report"
  | "completed"
  | "changes_requested"
  | "failed";

export interface Approval {
  decision: "approve" | "changes";
  note: string;
  decided_at: IsoDateTime | null;
}

/** Body of POST /api/v1/runs/{run_id}/decision: the decision and note of Approval. */
export type DecisionRequest = Pick<Approval, "decision" | "note">;

export interface RunState {
  run_id: string;
  stage: Stage;
  revision_count: number;
  approval: Approval | null;
  error: string | null;
  goal: Goal;
  investor_profile: InvestorProfile | null;
  market_research: MarketResearch | null;
  fundamental_analysis: FundamentalAnalysis | null;
  sentiment_evidence: SentimentEvidence | null;
  data_quality_report: DataQualityReport | null;
  risk_metrics: RiskMetrics | null;
  monte_carlo_result: MonteCarloResult | null;
  strategy_candidates: StrategyCandidates | null;
  validation_report: ValidationReport | null;
}

/** Planning assumptions the engine used for one preview (schemas/plan.py). Rates are decimals. */
export interface PlanAssumptions {
  /** Expected annual return, compounded monthly (0.08 = 8% a year). */
  annual_rate: number;
  /** Annual inflation, compounded yearly (0.03 = 3% a year). */
  inflation: number;
  /** Annual volatility used by the simulation (0.15 = 15% a year). */
  volatility: number;
}

/** Response of POST /api/v1/plan/preview (schemas/plan.py, docs/api-examples.md). */
export interface PlanPreview {
  /** The goal these figures were computed for, echoed back unchanged by the API. */
  goal: Goal;
  assumptions: PlanAssumptions;
  /** Nominal value of the plan at the horizon, in AED (engine.future_value). */
  future_value: number;
  /** future_value in today's money, in AED (engine.real_value). */
  real_value: number;
  /** Monthly saving that reaches the goal in today's money, in AED (engine.required_monthly_saving). */
  required_monthly_saving: number;
  /** Share of simulated paths that reach the goal in today's money, 0 to 1. */
  p_goal_real: number;
  /** Share of simulated paths that reach the goal amount before inflation, 0 to 1. */
  p_goal_nominal: number;
  /**
   * When the engine computed the figures (UTC). The API always sends it; only the mock
   * adapter, which computes nothing, sends null.
   */
  computed_at: IsoDateTime | null;
  /** One engine record per figure, source_id "preview:<field>" (url is null). */
  evidence: Evidence[];
}

/** GET /api/v1/health, from docs/api-examples.md. */
export interface Health {
  status: string;
  version: string;
}
