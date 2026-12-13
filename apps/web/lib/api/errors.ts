/**
 * One error type for every API failure, so screens can show a consistent message
 * without exposing response bodies, stack traces or financial payloads.
 */

export type ApiErrorKind =
  /** The request never got a response (offline, DNS, CORS, server down). */
  | "network"
  /** The server rejected the input (HTTP 422, FastAPI validation). */
  | "validation"
  /** The resource was not found (HTTP 404): every route exists, so this means an unknown run. */
  | "not_found"
  /** The request is not allowed in the current state (HTTP 409). */
  | "conflict"
  /** Too many requests in a short time (HTTP 429). */
  | "rate_limited"
  /** Any other non-2xx response. */
  | "server"
  /** A 2xx response whose body was empty or not the expected JSON. */
  | "bad_response";

/** One field problem from a FastAPI 422 body: {"detail": [{"loc": [...], "msg": "..."}]}. */
export interface FieldProblem {
  field: string;
  message: string;
}

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status: number | null;
  readonly fieldProblems: FieldProblem[];

  constructor(kind: ApiErrorKind, status: number | null, fieldProblems: FieldProblem[] = []) {
    super(MESSAGES[kind]);
    this.name = "ApiError";
    this.kind = kind;
    this.status = status;
    this.fieldProblems = fieldProblems;
  }
}

/** Plain-language messages. They name the problem and the recovery, never internals. */
const MESSAGES: Record<ApiErrorKind, string> = {
  network: "Nexora could not reach the server. Check your connection and try again.",
  validation: "The server could not accept these inputs. Check the highlighted fields.",
  not_found:
    "Nexora could not find this analysis. It may have ended when the server restarted. Start a new analysis from Setup.",
  conflict: "This action is not available at the current stage of the analysis.",
  rate_limited: "That was a lot of questions in a short time. Wait a minute, then try again.",
  server: "The server ran into a problem. Try again in a moment.",
  bad_response: "The server sent a response Nexora could not read. Try again in a moment.",
};

export function kindForStatus(status: number): ApiErrorKind {
  if (status === 404) return "not_found";
  if (status === 409) return "conflict";
  if (status === 422) return "validation";
  if (status === 429) return "rate_limited";
  return "server";
}

/** Reads FastAPI's standard 422 detail list without trusting its shape. */
export function readFieldProblems(body: unknown): FieldProblem[] {
  if (typeof body !== "object" || body === null || !("detail" in body)) return [];
  const detail = (body as { detail: unknown }).detail;
  if (!Array.isArray(detail)) return [];
  return detail.flatMap((item): FieldProblem[] => {
    if (typeof item !== "object" || item === null) return [];
    const { loc, msg } = item as { loc?: unknown; msg?: unknown };
    if (!Array.isArray(loc) || typeof msg !== "string") return [];
    const field = String(loc[loc.length - 1] ?? "");
    return field ? [{ field, message: msg }] : [];
  });
}
