"use client";

import { useCallback, useEffect, useState } from "react";
import { api, isAbort } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import type { RunState, Stage } from "@/lib/api/types";

/** Stages where the run waits for a person or has ended: polling stops. */
const SETTLED: Stage[] = ["awaiting_approval", "completed", "changes_requested", "failed"];
const POLL_MS = 2000;

export interface RunPoll {
  run: RunState | null;
  error: ApiError | null;
  /** True until the first answer arrives. */
  loading: boolean;
  /** Show a state the API returned elsewhere, e.g. the answer to POST /runs/{id}/decision. */
  replace: (run: RunState) => void;
}

/**
 * GET /api/v1/runs/{run_id}, repeated while the run is moving (tech stack section 7: "The
 * frontend polls this"). Stops at human review, completion or failure, and on unmount.
 */
export function useRunPolling(runId: string | null): RunPoll {
  const [result, setResult] = useState<{ id: string; run: RunState | null; error: ApiError | null } | null>(null);

  useEffect(() => {
    if (!runId) return;
    let stopped = false;
    let timer = 0;
    const controller = new AbortController();

    const tick = () => {
      api
        .getRun(runId, controller.signal)
        .then((run) => {
          if (stopped) return;
          setResult({ id: runId, run, error: null });
          if (!SETTLED.includes(run.stage)) timer = window.setTimeout(tick, POLL_MS);
        })
        .catch((error: unknown) => {
          if (stopped || isAbort(error)) return;
          const apiError = error instanceof ApiError ? error : new ApiError("bad_response", null);
          setResult((previous) => ({ id: runId, run: previous?.id === runId ? previous.run : null, error: apiError }));
          // An unknown run will not come back, so stop. Otherwise keep trying while the run
          // may still be moving; the last good state stays on screen.
          if (apiError.kind !== "not_found") timer = window.setTimeout(tick, POLL_MS * 2);
        });
    };
    tick();

    return () => {
      stopped = true;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [runId]);

  const current = result && result.id === runId ? result : null;
  const replace = useCallback((run: RunState) => setResult({ id: run.run_id, run, error: null }), []);
  return {
    run: current?.run ?? null,
    error: current?.error ?? null,
    loading: Boolean(runId) && !current,
    replace,
  };
}
