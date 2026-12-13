/**
 * The structure behind the preview figures, taken only from documented contracts:
 * - the engine signatures in docs/Nexora_AI_Tech_Stack.md section 6.1 (future_value,
 *   real_value, required_monthly_saving, simulate), and
 * - InvestorProfile in nexora/schemas/goal.py (the risk band sets the volatility assumption).
 * It describes which inputs feed which estimate. It computes nothing.
 */

export type Column = "input" | "assumption" | "engine" | "output";

export interface ProvenanceNode {
  id: string;
  column: Column;
  label: string;
}

export interface ProvenanceEdge {
  from: string;
  to: string;
}

export const COLUMNS: { id: Column; title: string }[] = [
  // Shown as "Example inputs" or "Earlier inputs" when the figures belong to another goal
  // (INPUTS_TITLE in lib/figures-for.ts).
  { id: "input", title: "Your inputs" },
  { id: "assumption", title: "Planning assumptions" },
  { id: "engine", title: "Nexora engine" },
  { id: "output", title: "Estimates" },
];

export const NODES: ProvenanceNode[] = [
  { id: "target", column: "input", label: "Savings goal" },
  { id: "years", column: "input", label: "Time horizon" },
  { id: "savings", column: "input", label: "Current savings" },
  { id: "monthly", column: "input", label: "Monthly contribution" },
  { id: "risk", column: "input", label: "Risk comfort" },
  { id: "rate", column: "assumption", label: "Expected return" },
  { id: "inflation", column: "assumption", label: "Inflation" },
  { id: "volatility", column: "assumption", label: "Volatility" },
  { id: "tvm", column: "engine", label: "Time-value engine" },
  { id: "mc", column: "engine", label: "Monte Carlo simulation" },
  { id: "nominal", column: "output", label: "Nominal value" },
  { id: "real", column: "output", label: "Today's-money value" },
  { id: "required", column: "output", label: "Monthly needed" },
  { id: "probability", column: "output", label: "Probability" },
];

export const EDGES: ProvenanceEdge[] = [
  // Inputs to the engine: every simulate() and TVM argument.
  { from: "target", to: "tvm" },
  { from: "target", to: "mc" },
  { from: "years", to: "tvm" },
  { from: "years", to: "mc" },
  { from: "savings", to: "tvm" },
  { from: "savings", to: "mc" },
  { from: "monthly", to: "tvm" },
  { from: "monthly", to: "mc" },
  // InvestorProfile: the risk band sets the volatility assumption.
  { from: "risk", to: "volatility" },
  // Assumptions to the engine.
  { from: "rate", to: "tvm" },
  { from: "rate", to: "mc" },
  { from: "inflation", to: "tvm" },
  { from: "inflation", to: "mc" },
  { from: "volatility", to: "mc" },
  // Engine to estimates.
  { from: "tvm", to: "nominal" },
  { from: "tvm", to: "real" },
  { from: "tvm", to: "required" },
  { from: "mc", to: "probability" },
];

/** Every node and edge on a path through `id`: what feeds it and what it feeds. */
export function pathThrough(id: string): { nodes: Set<string>; edges: Set<number> } {
  const nodes = new Set<string>([id]);
  const edges = new Set<number>();
  const walk = (current: string, direction: "up" | "down") => {
    EDGES.forEach((edge, index) => {
      const next = direction === "up" ? (edge.to === current ? edge.from : null) : edge.from === current ? edge.to : null;
      if (next && !edges.has(index)) {
        edges.add(index);
        nodes.add(next);
        walk(next, direction);
      }
    });
  };
  walk(id, "up");
  walk(id, "down");
  return { nodes, edges };
}

/** Layout in scene units: four columns across a 12 by 7 view, rows centred in each column. */
export const VIEW = { width: 12, height: 7, tilt: 0.32 } as const;
const COLUMN_X: Record<Column, number> = { input: -4.5, assumption: -1.5, engine: 1.5, output: 4.5 };
const ROW_GAP: Record<Column, number> = { input: 1.15, assumption: 1.4, engine: 2.1, output: 1.35 };

export function nodePosition(node: ProvenanceNode): [number, number, number] {
  const inColumn = NODES.filter((candidate) => candidate.column === node.column);
  const index = inColumn.indexOf(node);
  const gap = ROW_GAP[node.column];
  const y = ((inColumn.length - 1) / 2 - index) * gap - 0.35;
  return [COLUMN_X[node.column], y, 0];
}

/** Plate size in scene units, by column: shape encodes the kind of node. */
export const PLATE: Record<Column, { w: number; h: number; d: number }> = {
  input: { w: 2.3, h: 0.78, d: 0.14 },
  assumption: { w: 2.3, h: 0.78, d: 0.06 },
  engine: { w: 2.3, h: 1.25, d: 0.5 },
  output: { w: 2.3, h: 0.86, d: 0.14 },
};
