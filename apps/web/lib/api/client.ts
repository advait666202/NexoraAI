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

import { ApiError, kindForStatus, readDetailText, readFieldProblems } from "./errors";
import { USE_MOCKS } from "./mode";
import type { StartRunResponse } from "./provisional";
import type {
  AssistantReply,
  AssistantRequest,
  DecisionRequest,
  Evidence,
  Goal,
  Health,
  PlanPreview,
  RunReport,
  RunState,
} from "./types";

/** Progress the advisor reports while it answers (the SSE "status" events). */
export interface AssistantProgress {
  stage: "routing" | "answered";
  topic?: string;
  agents_used?: string[];
}

export interface AssistantCallOptions {
  signal?: AbortSignal;
  onProgress?: (progress: AssistantProgress) => void;
}

export interface NexoraApi {
  getHealth(signal?: AbortSignal): Promise<Health>;
  previewPlan(goal: Goal, signal?: AbortSignal): Promise<PlanPreview>;
  startRun(goal: Goal, signal?: AbortSignal): Promise<StartRunResponse>;
  getRun(runId: string, signal?: AbortSignal): Promise<RunState>;
  /** Returns the run after the decision (docs/api-examples.md, "Agent runs"). */
  postDecision(runId: string, body: DecisionRequest, signal?: AbortSignal): Promise<RunState>;
  /** The report has no documented shape yet (PART_A_HANDOFF.md, request A5). */
  getReport(runId: string, signal?: AbortSignal): Promise<RunReport>;
  getEvidence(runId: string, signal?: AbortSignal): Promise<Evidence[]>;
  /** Advisor chat. Streams progress (SSE) when the server supports it, else plain JSON. */
  sendAssistantMessage(body: AssistantRequest, options?: AssistantCallOptions): Promise<AssistantReply>;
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

  const body = await readJson(response);
  if (!response.ok) {
    throw new ApiError(kindForStatus(response.status), response.status, readFieldProblems(body), readDetailText(body));
  }
  if (body === null || typeof body !== "object") {
    throw new ApiError("bad_response", response.status);
  }
  return body as T;
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text().catch(() => "");
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function isAssistantReply(value: unknown): value is AssistantReply {
  if (typeof value !== "object" || value === null) return false;
  const reply = value as Partial<AssistantReply>;
  return (
    typeof reply.text === "string" &&
    Array.isArray(reply.figures) &&
    Array.isArray(reply.citations) &&
    Array.isArray(reply.options) &&
    Array.isArray(reply.suggestions)
  );
}

/** One Server-Sent Events block: "event: name" and "data: json" lines. */
function parseEvent(block: string): { event: string; data: unknown } | null {
  let event = "message";
  const data: string[] = [];
  for (const line of block.split("\n")) {
    if (line.startsWith("event:")) event = line.slice(6).trim();
    else if (line.startsWith("data:")) data.push(line.slice(5).trimStart());
  }
  if (data.length === 0) return null;
  try {
    return { event, data: JSON.parse(data.join("\n")) };
  } catch {
    return null;
  }
}

/**
 * POST /assistant/messages with Accept: text/event-stream. Reads "status" events into
 * onProgress and returns the "reply" event. A server that answers with JSON instead is
 * read as JSON.
 */
async function sendAssistantMessage(
  body: AssistantRequest,
  { signal, onProgress }: AssistantCallOptions = {},
): Promise<AssistantReply> {
  let response: Response;
  try {
    response = await fetch(`${BASE}/assistant/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "text/event-stream, application/json" },
      body: JSON.stringify(body),
      signal,
      cache: "no-store",
    });
  } catch (cause) {
    if (signal?.aborted) throw cause;
    throw new ApiError("network", null);
  }

  if (!response.ok) {
    const problem = await readJson(response);
    throw new ApiError(kindForStatus(response.status), response.status, readFieldProblems(problem));
  }

  const type = response.headers.get("content-type") ?? "";
  if (!type.includes("text/event-stream") || !response.body) {
    const reply = await readJson(response);
    if (!isAssistantReply(reply)) throw new ApiError("bad_response", response.status);
    return reply;
  }

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (value) buffer += value.replace(/\r\n/g, "\n");
      let end = buffer.indexOf("\n\n");
      while (end >= 0) {
        const parsed = parseEvent(buffer.slice(0, end));
        buffer = buffer.slice(end + 2);
        end = buffer.indexOf("\n\n");
        if (!parsed) continue;
        if (parsed.event === "status") onProgress?.(parsed.data as AssistantProgress);
        else if (parsed.event === "error") throw new ApiError("server", response.status);
        else if (parsed.event === "reply") {
          if (!isAssistantReply(parsed.data)) throw new ApiError("bad_response", response.status);
          return parsed.data;
        }
      }
      if (done) break;
    }
  } catch (cause) {
    if (cause instanceof ApiError || signal?.aborted) throw cause;
    throw new ApiError("network", null);
  } finally {
    reader.cancel().catch(() => undefined);
  }
  throw new ApiError("bad_response", response.status);
}

const encode = encodeURIComponent;

const httpApi: NexoraApi = {
  getHealth: (signal) => request<Health>("GET", "/health", { signal }),
  previewPlan: (goal, signal) => request<PlanPreview>("POST", "/plan/preview", { body: goal, signal }),
  startRun: (goal, signal) => request<StartRunResponse>("POST", "/runs", { body: goal, signal }),
  getRun: (runId, signal) => request<RunState>("GET", `/runs/${encode(runId)}`, { signal }),
  postDecision: (runId, body, signal) =>
    request<RunState>("POST", `/runs/${encode(runId)}/decision`, { body, signal }),
  getReport: (runId, signal) => request<RunReport>("GET", `/runs/${encode(runId)}/report`, { signal }),
  getEvidence: (runId, signal) =>
    request<Evidence[]>("GET", `/runs/${encode(runId)}/evidence`, { signal }),
  sendAssistantMessage,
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
  sendAssistantMessage: (body, options) => loadMock().then((m) => m.sendAssistantMessage(body, options)),
};

export const api: NexoraApi = USE_MOCKS ? lazyMockApi : httpApi;

/** True when an error only means the request was cancelled on purpose. */
export function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}
