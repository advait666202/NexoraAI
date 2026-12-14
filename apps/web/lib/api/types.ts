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
  /** 1-year value at risk at 95%, as a positive decimal of the amount invested. */
  var_1y_95?: number | null;
  /** 1-year conditional value at risk at 95% (average loss in the worst 5% of first years). */
  cvar_1y_95?: number | null;
  /** The volatility model behind the simulation, with its evidence ("risk:..." records). */
  volatility_model?: VolatilityModelInfo | null;
  /** The same simulation at constant historical volatility. Null when the model is the fallback. */
  baseline?: MonteCarloResult | null;
}

/** How the risk agent modelled volatility (schemas/quant.py). Rates are annualised decimals. */
export interface VolatilityModelInfo {
  /** "GARCH(1,1) with Student-t errors" or "Constant volatility (historical)". */
  model: string;
  fallback: boolean;
  fallback_reason: string | null;
  series: string | null;
  observations: number;
  /** Trading date of the last return in the fit window. */
  fit_end: IsoDate | null;
  current_volatility: number;
  long_run_volatility: number;
  /** Simulated years (1 to 3) that follow the forecast before the long run takes over. */
  conditional_years: number;
  persistence: number | null;
  degrees_of_freedom: number | null;
  evidence: Evidence[];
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

/**
 * GET /api/v1/runs/{run_id}/report (docs/api-examples.md, "Agent runs"): the approved plan,
 * every part as the agents returned it, plus all evidence. Written once the run is completed;
 * 409 before. No figure is added by the report.
 */
export interface RunReport {
  run_id: string;
  generated_at: IsoDateTime;
  goal: Goal;
  approval: Approval | null;
  investor_profile: InvestorProfile | null;
  risk_metrics: RiskMetrics | null;
  monte_carlo_result: MonteCarloResult | null;
  strategy_candidates: StrategyCandidates | null;
  validation_report: ValidationReport | null;
  data_quality_report: DataQualityReport | null;
  evidence: Evidence[];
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
   * The full simulation behind the two probabilities (engine.simulate, 10,000 paths, seed 42):
   * mean and median at the horizon and the 10th to 90th percentiles for every year, in today's
   * AED. Absent from APIs that predate it and from the mock, which computes nothing.
   */
  monte_carlo?: MonteCarloResult | null;
  /**
   * When the engine computed the figures (UTC). The API always sends it; only the mock
   * adapter, which computes nothing, sends null.
   */
  computed_at: IsoDateTime | null;
  /** One engine record per figure, source_id "preview:<field>" (url is null). */
  evidence: Evidence[];
}

/* ---- Advisor chat: POST /api/v1/assistant/messages (schemas/assistant.py) ---------- */

export type AssistantTopic =
  | "goals"
  | "tvm"
  | "invest_or_wait"
  | "datasets"
  | "news"
  | "agent_evals"
  | "refusal"
  | "general";
export type AssistantTool =
  | "topic_router"
  | "guardrail"
  | "run_state_reader"
  | "engine_tvm"
  | "engine_monte_carlo"
  | "engine_timing"
  | "evidence_store"
  | "dataset_catalogue"
  | "news"
  | "llm_phrasing";
export type TimingOptionKey = "invest_now" | "phase_in" | "wait" | "reserve_first";

export interface AssistantMessage {
  role: "user" | "assistant";
  /** 1 to 2,000 characters. */
  content: string;
}

/** Body of POST /api/v1/assistant/messages. The last message must come from the user. */
export interface AssistantRequest {
  run_id?: string | null;
  /** Left out until a goal is set up; the reply then has no figures. */
  goal?: Goal | null;
  /** Optional; when sent it must equal goal.goal_type (else 422). */
  goal_type?: GoalType | null;
  /** Oldest first, at most 20. */
  messages: AssistantMessage[];
}

/** One evidence record a reply rests on. */
export interface AssistantCitation {
  evidence_id: string;
  /** Dataset or source name, with its publisher. */
  source: string;
  /** What the record supports, in plain words. */
  claim: string;
  /** When the data was fetched or computed (UTC). The API always sends it; only the mock sends null. */
  date: IsoDateTime | null;
  /** Null only for figures the engine computed itself. */
  url: string | null;
}

/** One number in a reply: always from the engine, never from a language model. */
export interface AssistantFigure {
  label: string;
  value: number;
  unit: "AED" | "probability" | "rate" | "years";
  source: "engine";
  /** The citation this figure rests on. */
  evidence_id: string;
  /** For an invest-or-wait comparison, the option this figure belongs to. */
  option: TimingOptionKey | null;
}

export interface AssistantOption {
  key: TimingOptionKey;
  title: string;
  trade_off: string;
}

/** Response of POST /api/v1/assistant/messages, and the SSE "reply" event. */
export interface AssistantReply {
  text: string;
  topic: AssistantTopic;
  figures: AssistantFigure[];
  options: AssistantOption[];
  citations: AssistantCitation[];
  agents_used: AssistantTool[];
  suggestions: string[];
  /** True if a language model wrote part of the text. It never writes numbers. */
  llm_used: boolean;
  /** When the answer was computed (UTC). Only the mock, which computes nothing, sends null. */
  computed_at: IsoDateTime | null;
}

/** GET /api/v1/health, from docs/api-examples.md. */
export interface Health {
  status: string;
  version: string;
}
