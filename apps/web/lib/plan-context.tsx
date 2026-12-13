"use client";

import { createContext, useContext, useMemo, useState } from "react";
import type { Goal } from "./api/types";

/**
 * The plan the person is working on in this tab: the last goal Setup accepted and the run
 * it started. Held in memory only (design.md 9.5, master prompt section 15): nothing is
 * written to browser storage, so a reload starts clean.
 */
interface PlanState {
  goal: Goal | null;
  runId: string | null;
  setGoal: (goal: Goal | null) => void;
  setRunId: (runId: string | null) => void;
}

const PlanContext = createContext<PlanState | null>(null);

export function PlanProvider({ children }: { children: React.ReactNode }) {
  const [goal, setGoal] = useState<Goal | null>(null);
  const [runId, setRunId] = useState<string | null>(null);
  const value = useMemo(() => ({ goal, runId, setGoal, setRunId }), [goal, runId]);
  return <PlanContext.Provider value={value}>{children}</PlanContext.Provider>;
}

export function usePlan(): PlanState {
  const context = useContext(PlanContext);
  if (!context) throw new Error("usePlan must be used inside PlanProvider");
  return context;
}
