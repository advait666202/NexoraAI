/**
 * The evidence behind one risk figure, read from the records the risk agent returned with
 * its volatility model (source_id "risk:<figure>", apps/api/nexora/engine/risk.py). A missing
 * record stays missing: the date and link show as not provided, never filled in.
 */

import type { EvidenceDetail } from "@/components/evidence-reference";
import type { VolatilityModelInfo } from "./api/types";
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
  };
}
