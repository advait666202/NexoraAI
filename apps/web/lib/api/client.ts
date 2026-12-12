/**
 * Typed client for the /api/v1 routes (docs/Nexora_AI_Tech_Stack.md, section 7).
 *
 * - Always calls the relative path /api/v1/..., so every Vercel preview talks to its
 *   own backend. Never an absolute or external URL.
 * - NEXT_PUBLIC_USE_MOCKS=1 swaps in the mock adapter (lib/api/mock.ts). The choice is
 *   made once, at build time. When mocks are off, a failed request is reported as an
 *   error; it never falls back to mock data.
 * - Every failure becomes an ApiError with a plain-language message.
 */

import { ApiError, kindForStatus, readFieldProblems } from "./errors";
import { USE_MOCKS } from "./mode";
import type { PlanPreview, StartRunResponse } from "./provisional";
import type { DecisionRequest, Evidence, Goal, Health, RunState } from "./types";

export interface NexoraApi {
  getHealth(signal?: AbortSignal): Promise<Health>;
  previewPlan(goal: Goal, signal?: AbortSignal): Promise<PlanPreview>;
  startRun(goal: Goal, signal?: AbortSignal): Promise<StartRunResponse>;
  getRun(runId: string, signal?: AbortSignal): Promise<RunState>;
  postDecision(runId: string, body: DecisionRequest, signal?: AbortSignal): Promise<unknown>;
  /** The report has no documented shape yet (PART_A_HANDOFF.md, request A5). */
  getReport(runId: string, signal?: AbortSignal): Promise<unknown>;
  getEvidence(runId: string, signal?: AbortSignal): Promise<Evidence[]>;
}

const BASE = "/api/v1";


async function request<T>(
  method: "GET" | "POST",
  path: string,
  options: { body?: unknown; signal?: AbortSignal } = {},
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${BASE}${path}`, {
      method,
      headers: options.body === undefined ? undefined : { "Content-Type": "application/json" },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal,
      cache: "no-store",
    });
  } catch (cause) {
    if (options.signal?.aborted) throw cause; // Cancelled on purpose: let the caller ignore it.
    throw new ApiError("network", null);
  }

  let body: unknown = null;
  const text = await response.text().catch(() => "");
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = null;
    }
  }

  if (!response.ok) {
    throw new ApiError(kindForStatus(response.status), response.status, readFieldProblems(body));
  }
  if (body === null || typeof body !== "object") {
    throw new ApiError("bad_response", response.status);
  }
  return body as T;
}

const encode = encodeURIComponent;

const httpApi: NexoraApi = {
  getHealth: (signal) => request<Health>("GET", "/health", { signal }),
  previewPlan: (goal, signal) => request<PlanPreview>("POST", "/plan/preview", { body: goal, signal }),
  startRun: (goal, signal) => request<StartRunResponse>("POST", "/runs", { body: goal, signal }),
  getRun: (runId, signal) => request<RunState>("GET", `/runs/${encode(runId)}`, { signal }),
  postDecision: (runId, body, signal) =>
    request<unknown>("POST", `/runs/${encode(runId)}/decision`, { body, signal }),
  getReport: (runId, signal) => request<unknown>("GET", `/runs/${encode(runId)}/report`, { signal }),
  getEvidence: (runId, signal) =>
    request<Evidence[]>("GET", `/runs/${encode(runId)}/evidence`, { signal }),
};

/**
 * The mock adapter is loaded on first use and only in mock mode, so its fixed figures
 * are never part of what a real-API build loads in the browser.
 */
const loadMock = () => import("./mock").then((module) => module.mockApi);

const lazyMockApi: NexoraApi = {
  getHealth: (signal) => loadMock().then((m) => m.getHealth(signal)),
  previewPlan: (goal, signal) => loadMock().then((m) => m.previewPlan(goal, signal)),
  startRun: (goal, signal) => loadMock().then((m) => m.startRun(goal, signal)),
  getRun: (runId, signal) => loadMock().then((m) => m.getRun(runId, signal)),
  postDecision: (runId, body, signal) => loadMock().then((m) => m.postDecision(runId, body, signal)),
  getReport: (runId, signal) => loadMock().then((m) => m.getReport(runId, signal)),
  getEvidence: (runId, signal) => loadMock().then((m) => m.getEvidence(runId, signal)),
};

export const api: NexoraApi = USE_MOCKS ? lazyMockApi : httpApi;

/** True when an error only means the request was cancelled on purpose. */
export function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}
