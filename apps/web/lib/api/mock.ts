/**
 * Mock adapter, used only when NEXT_PUBLIC_USE_MOCKS=1.
 *
 * Every figure here is a FIXED mock API output: the base case from
 * docs/Nexora_AI_Tech_Stack.md, section 6.1. Nothing is calculated. The mock does not
 * know how to price other inputs, so the preview always answers for the base-case
 * amounts (the "example goal") and echoes them back in `goal`. Screens compare that echo
 * with the person's goal and label every figure as the example goal's when they differ
 * (figuresFor in app/dashboard/_components/use-dashboard-data.ts). The mock never
 * presents the example figures as the person's own, and never computes figures to fill
 * the gap: only the real API prices other goals.
 *
 * For testing the data states in a browser, add ?mock=<scenario> to the page URL:
 *   slow     every call takes 4 seconds (loading state)
 *   error    every call fails with HTTP 500 (error state)
 *   offline  every call fails before reaching the server (network error state)
 *   invalid  POST calls fail with a FastAPI-style 422 on target_amount (validation state)
 * Scenarios are read in the browser only and have no effect when mocks are off.
 *
 * The advisor chat (sendAssistantMessage) answers nothing in mock mode. Its reply only
 * restates the figures the mock preview returned, labelled with the goal they belong to and
 * with their evidence as it stands (the mock has no engine records, so each citation says
 * the figure is a fixed example). It says that answers and recommendations need the live
 * API. It never routes the question, compares options or writes advice.
 */

import { GOAL_NOUN, figuresFor } from "../figures-for";
import { formatAmount } from "../format";
import { ApiError } from "./errors";
import type { NexoraApi } from "./client";
import type { StartRunResponse } from "./provisional";
import type {
  AssistantCitation,
  AssistantFigure,
  AssistantReply,
  DecisionRequest,
  Evidence,
  Goal,
  Health,
  PlanPreview,
  RunState,
} from "./types";

const BASE_CASE = {
  target_amount: 1_000_000,
  years: 20,
  current_savings: 50_000,
  monthly_saving: 2_500,
} as const;

const BASE_CASE_PREVIEW = {
  assumptions: { annual_rate: 0.08, inflation: 0.03, volatility: 0.15 },
  future_value: 1_718_891,
  real_value: 951_708,
  required_monthly_saving: 2_648,
  p_goal_real: 0.36,
  p_goal_nominal: 0.82,
} as const;

type Scenario = "normal" | "slow" | "error" | "offline" | "invalid";

function currentScenario(): Scenario {
  if (typeof window === "undefined") return "normal";
  const value = new URLSearchParams(window.location.search).get("mock");
  if (value === "slow" || value === "error" || value === "offline" || value === "invalid") {
    return value;
  }
  return "normal";
}

function wait(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(signal.reason);
      },
      { once: true },
    );
  });
}

/** Simulates network latency and the failure scenarios. */
async function respond<T>(make: () => T, opts: { signal?: AbortSignal; post?: boolean } = {}): Promise<T> {
  const scenario = currentScenario();
  await wait(scenario === "slow" ? 4000 : 650, opts.signal);
  if (scenario === "offline") throw new ApiError("network", null);
  if (scenario === "error") throw new ApiError("server", 500);
  if (scenario === "invalid" && opts.post) {
    throw new ApiError("validation", 422, [
      { field: "target_amount", message: "Mock validation error: Input should be greater than 0" },
    ]);
  }
  return make();
}

/** Runs started in this browser tab. Kept in memory only; nothing is written to storage. */
const runs = new Map<string, RunState>();
const startedAt = new Map<string, number>();
/** MOCK ONLY: the stage a mock run moved to after the person's decision. */
const decidedStage = new Map<string, RunState["stage"]>();

/**
 * MOCK ONLY: the stage a mock run reports, by seconds since it started. It walks the
 * documented Stage order and stops at human review, where a real run pauses. It fills no
 * agent outputs: those arrive only from the real API.
 */
const MOCK_SCHEDULE: [number, RunState["stage"]][] = [
  [0, "queued"],
  [2, "profiling"],
  [5, "research"],
  [10, "quality_gate"],
  [12, "risk"],
  [15, "portfolio"],
  [18, "critic"],
  [22, "awaiting_approval"],
];

function mockStage(runId: string): RunState["stage"] {
  const elapsed = (Date.now() - (startedAt.get(runId) ?? Date.now())) / 1000;
  let stage: RunState["stage"] = "queued";
  for (const [at, next] of MOCK_SCHEDULE) if (elapsed >= at) stage = next;
  return stage;
}

function newRunId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : "00000000-0000-4000-8000-000000000000";
}

type PreviewField = "p_goal_real" | "p_goal_nominal" | "real_value" | "required_monthly_saving";

/** MOCK ONLY: the advisor's reply, built from a preview the mock already returned. */
function mockAssistantReply(preview: PlanPreview, goal: Goal): AssistantReply {
  const whose = figuresFor(preview.goal, goal);
  const noun = GOAL_NOUN[whose];
  const rows: [PreviewField, string, AssistantFigure["unit"]][] = [
    ["p_goal_real", `Chance of reaching ${noun} in today's money`, "probability"],
    ["p_goal_nominal", `Chance of reaching ${noun} before inflation`, "probability"],
    ["real_value", `Value at the horizon for ${noun}, in today's money`, "AED"],
    ["required_monthly_saving", `Monthly saving needed for ${noun}`, "AED"],
  ];
  const figures: AssistantFigure[] = rows.map(([field, label, unit]) => ({
    label,
    value: preview[field],
    unit,
    source: "engine",
    evidence_id: `preview:${field}`,
    option: null,
  }));
  const citations: AssistantCitation[] = rows.map(([field, label]) => {
    const record = preview.evidence.find((item) => item.source_id === `preview:${field}`);
    return record
      ? {
          evidence_id: record.source_id,
          source: `${record.source_name}. Published by ${record.publisher}.`,
          claim: record.claim,
          date: record.retrieved_at,
          url: record.url,
        }
      : {
          evidence_id: `preview:${field}`,
          source: "Mock data: a fixed example figure from docs/Nexora_AI_Tech_Stack.md, section 6.1.",
          claim: `${label}: a fixed example figure. The engine did not compute it, so it has no engine record.`,
          date: null,
          url: null,
        };
  });
  const example = whose === "your-goal"
    ? ""
    : ` They belong to the example goal of AED ${formatAmount(preview.goal.target_amount)} in ${preview.goal.years} years, not to your goal.`;
  return {
    text:
      "Mock mode can't answer questions: answers and recommendations need the live API. " +
      `Here are the figures the preview already returned for ${noun}, unchanged, with their evidence.${example}`,
    topic: "general",
    figures,
    options: [],
    citations,
    agents_used: [],
    suggestions: [],
    llm_used: false,
    computed_at: null,
  };
}

export const mockApi: NexoraApi = {
  getHealth: (signal) => respond<Health>(() => ({ status: "ok", version: "mock" }), { signal }),

  previewPlan: (goal: Goal, signal) =>
    respond<PlanPreview>(
      () => ({
        // Echo the base-case amounts the fixed figures belong to, with the request's
        // own risk comfort and exclusions (the base case does not specify them).
        goal: { ...goal, ...BASE_CASE },
        ...BASE_CASE_PREVIEW,
        assumptions: { ...BASE_CASE_PREVIEW.assumptions },
        // The mock computes nothing, so it has no computation time and no engine records.
        computed_at: null,
        evidence: [],
      }),
      { signal, post: true },
    ),

  startRun: (goal: Goal, signal) =>
    respond<StartRunResponse>(
      () => {
        const run_id = newRunId();
        startedAt.set(run_id, Date.now());
        runs.set(run_id, {
          run_id,
          stage: "queued",
          revision_count: 0,
          approval: null,
          error: null,
          goal,
          investor_profile: null,
          market_research: null,
          fundamental_analysis: null,
          sentiment_evidence: null,
          data_quality_report: null,
          risk_metrics: null,
          monte_carlo_result: null,
          strategy_candidates: null,
          validation_report: null,
        });
        return { run_id };
      },
      { signal, post: true },
    ),

  getRun: (runId, signal) =>
    respond<RunState>(
      () => {
        const run = runs.get(runId);
        if (!run) throw new ApiError("not_found", 404);
        return { ...run, stage: decidedStage.get(runId) ?? mockStage(runId) };
      },
      { signal },
    ),

  // Records the decision only, like the API: approve completes the run, changes ends it.
  postDecision: (runId: string, body: DecisionRequest, signal) =>
    respond<RunState>(
      () => {
        const run = runs.get(runId);
        if (!run) throw new ApiError("not_found", 404);
        if ((decidedStage.get(runId) ?? mockStage(runId)) !== "awaiting_approval") {
          throw new ApiError("conflict", 409);
        }
        const stage: RunState["stage"] = body.decision === "approve" ? "completed" : "changes_requested";
        const decided: RunState = {
          ...run,
          stage,
          approval: { decision: body.decision, note: body.note, decided_at: new Date().toISOString() },
        };
        runs.set(runId, decided);
        decidedStage.set(runId, stage);
        return decided;
      },
      { signal, post: true },
    ),

  // Not mocked yet: these belong to later screens.
  getReport: (_runId, signal) =>
    respond<never>(() => {
      throw new ApiError("not_found", 404);
    }, { signal }),

  getEvidence: (_runId, signal) =>
    respond<Evidence[]>(() => {
      throw new ApiError("not_found", 404);
    }, { signal }),

  sendAssistantMessage: async (body, options = {}) => {
    options.onProgress?.({ stage: "routing" });
    const preview = await mockApi.previewPlan(body.goal, options.signal);
    options.onProgress?.({ stage: "answered", agents_used: [] });
    return mockAssistantReply(preview, body.goal);
  },
};
