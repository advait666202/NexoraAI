"use client";

import { useEffect, useState } from "react";
import { api, isAbort } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import { USE_MOCKS } from "@/lib/api/mode";
import { MOCK_EXAMPLE_GOAL } from "@/lib/api/mock-example";
import type { Goal, PlanPreview, RunState } from "@/lib/api/types";
import { type FiguresFor, figuresFor as whoseFigures } from "@/lib/figures-for";
import { usePlan } from "@/lib/plan-context";

/** The answer to one request, tagged with the key it was made for. */
interface Settled<T> {
  key: string;
  data: T | null;
  error: ApiError | null;
}

export type GoalSource = "setup" | "mock-example" | "none";
export type { FiguresFor };

export interface DashboardData {
  goal: Goal | null;
  goalSource: GoalSource;
  runId: string | null;
  preview: {
    loading: boolean;
    data: PlanPreview | null;
    error: ApiError | null;
    /**
     * Which goal the figures on screen belong to (lib/figures-for.ts). Every label says so
     * when it is not the person's own goal.
     */
    figuresFor: FiguresFor;
    /** The figures belong to earlier inputs and are kept while a new answer loads or failed. */
    stale: boolean;
  };
  run: { loading: boolean; data: RunState | null; error: ApiError | null };
  retry: () => void;
}

function toApiError(error: unknown): ApiError {
  return error instanceof ApiError ? error : new ApiError("bad_response", null);
}

/**
 * Reads the plan for the Dashboard: POST /plan/preview for the goal and, when Setup started
 * one, GET /runs/{id}. Nothing here calculates a figure; it only fetches and compares keys.
 */
export function useDashboardData(): DashboardData {
  const plan = usePlan();
  const goal = plan.goal ?? (USE_MOCKS ? MOCK_EXAMPLE_GOAL : null);
  const goalSource: GoalSource = plan.goal ? "setup" : goal ? "mock-example" : "none";
  const goalKey = goal ? JSON.stringify(goal) : "";
  const runKey = plan.runId ?? "";

  const [attempt, setAttempt] = useState(0);
  const [preview, setPreview] = useState<Settled<PlanPreview> | null>(null);
  const [run, setRun] = useState<Settled<RunState> | null>(null);

  const previewKey = `${goalKey}#${attempt}`;
  const runRequestKey = `${runKey}#${attempt}`;

  useEffect(() => {
    if (!goalKey) return;
    const controller = new AbortController();
    api
      .previewPlan(JSON.parse(goalKey) as Goal, controller.signal)
      .then((data) => setPreview({ key: previewKey, data, error: null }))
      .catch((error: unknown) => {
        if (isAbort(error) || controller.signal.aborted) return;
        setPreview({ key: previewKey, data: null, error: toApiError(error) });
      });
    return () => controller.abort();
  }, [goalKey, previewKey]);

  useEffect(() => {
    if (!runKey) return;
    const controller = new AbortController();
    api
      .getRun(runKey, controller.signal)
      .then((data) => setRun({ key: runRequestKey, data, error: null }))
      .catch((error: unknown) => {
        if (isAbort(error) || controller.signal.aborted) return;
        setRun({ key: runRequestKey, data: null, error: toApiError(error) });
      });
    return () => controller.abort();
  }, [runKey, runRequestKey]);

  const previewCurrent = preview?.key === previewKey ? preview : null;
  // Keep the last figures on screen while a new request runs, marked as out of date.
  const shownPreview = previewCurrent?.data ?? preview?.data ?? null;
  const runCurrent = run?.key === runRequestKey ? run : null;

  // With no goal from Setup, mock mode shows the example goal itself, so its figures are the
  // example goal's even though they match the goal in the header.
  const figuresFor: FiguresFor =
    goalSource === "mock-example" ? "example-goal" : shownPreview ? whoseFigures(shownPreview.goal, goal) : "your-goal";

  return {
    goal,
    goalSource,
    runId: plan.runId,
    preview: {
      loading: Boolean(goalKey) && !previewCurrent,
      data: shownPreview,
      error: previewCurrent?.error ?? null,
      figuresFor,
      stale: figuresFor === "other-goal",
    },
    run: {
      loading: Boolean(runKey) && !runCurrent,
      data: runCurrent?.data ?? run?.data ?? null,
      error: runCurrent?.error ?? null,
    },
    retry: () => setAttempt((count) => count + 1),
  };
}
