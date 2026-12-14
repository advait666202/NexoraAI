/**
 * The evidence behind one preview figure, read from the records the API returned with it
 * (source_id "preview:<field>", docs/api-examples.md). Missing records stay missing: the
 * date and link are shown as not provided, never filled in.
 */

import type { EvidenceDetail } from "@/components/evidence-reference";
import type { PlanPreview } from "./api/types";
import { formatUtc } from "./format";

export type PreviewFigure =
  | "future_value"
  | "real_value"
  | "required_monthly_saving"
  | "p_goal_real"
  | "p_goal_nominal"
  | "mean_real"
  | "median_real"
  | "percentiles_by_year";

const ENGINE_FALLBACK = "Nexora engine, from the inputs and the planning assumptions.";

export function previewEvidenceRecord(preview: PlanPreview, field: PreviewFigure) {
  return (preview.evidence ?? []).find((record) => record.source_id === `preview:${field}`) ?? null;
}

export function previewEvidence(preview: PlanPreview, field: PreviewFigure, method: string): EvidenceDetail {
  const record = previewEvidenceRecord(preview, field);
  return {
    source: record ? `${record.source_name}. Published by ${record.publisher}.` : ENGINE_FALLBACK,
    method,
    date: record ? formatUtc(record.retrieved_at) : null,
    url: record?.url ?? null,
    status: { kind: "model", label: "Model output" },
  };
}
