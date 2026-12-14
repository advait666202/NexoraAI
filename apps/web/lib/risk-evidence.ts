/**
 * The evidence behind one risk figure, read from the records the risk agent returned with
 * its volatility model (source_id "risk:<figure>", apps/api/nexora/engine/risk.py). A missing
 * record stays missing: the date and link show as not provided, never filled in.
 */

import type { EvidenceDetail } from "@/components/evidence-reference";
import type { RiskMetrics, VolatilityModelInfo } from "./api/types";
import { formatUtc } from "./format";

export type RiskFigure = "volatility_model" | "var_1y_95" | "cvar_1y_95" | "max_drawdown" | "baseline";

export function riskEvidence(model: VolatilityModelInfo, figure: RiskFigure, method: string): EvidenceDetail {
  const record = model.evidence.find((item) => item.source_id === `risk:${figure}`) ?? null;
  return {
    source: record
      ? `${record.source_name}. Published by ${record.publisher}.`
      : "Nexora engine. The API returned no evidence record for this figure.",
    // The engine's own claim says how the figure was computed; the fallback text only when it is missing.
    method: record?.claim ?? method,
    date: record ? formatUtc(record.retrieved_at) : null,
    url: record?.url ?? null,
    status: { kind: "model", label: "Model output" },
    recordId: record?.source_id ?? null,
  };
}

/**
 * A risk figure's evidence on Review and the Report, only when the run returned the record
 * for that exact figure. Otherwise nothing is attached here: the figure keeps its section's
 * general reference, and no record is implied.
 */
export function riskRecordEvidence(risk: RiskMetrics, figure: RiskFigure): EvidenceDetail | undefined {
  const model = risk.volatility_model;
  if (!model?.evidence.some((item) => item.source_id === `risk:${figure}`)) return undefined;
  // The record exists, so its own claim is the method.
  return riskEvidence(model, figure, "");
}
