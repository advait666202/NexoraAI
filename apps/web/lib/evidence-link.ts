import type { Evidence } from "./api/types";

/**
 * Links from a figure to its record on the Evidence page (design-spec 7.4: "start with the
 * claim or metric that led the user to this evidence view"). The URL carries the record's
 * source_id and the figure's label, never a figure or any of the goal's inputs.
 */

/** The longest figure label the Evidence page shows from the URL. */
export const FROM_MAX = 160;

export interface EvidenceFocus {
  /** The source_id of the record to open. */
  record: string;
  /** The label of the figure the person came from, if any. */
  from: string | null;
}

export function evidenceHref(recordId: string, from?: string): string {
  const params = new URLSearchParams({ record: recordId });
  if (from) params.set("from", from.slice(0, FROM_MAX));
  return `/evidence?${params.toString()}`;
}

export function readEvidenceFocus(params: { get(name: string): string | null }): EvidenceFocus | null {
  const record = params.get("record")?.trim();
  if (!record) return null;
  const from = params.get("from")?.trim().slice(0, FROM_MAX) || null;
  return { record, from };
}

/**
 * Where a record comes from, from the contract alone: an outside source carries its link, and
 * what Nexora produced itself (an engine figure, a development stand-in) has none
 * (Evidence.url is null, PART_A_HANDOFF.md A3).
 */
export type RecordOrigin = "external" | "computed";

export function recordOrigin(record: Evidence): RecordOrigin {
  return record.url ? "external" : "computed";
}

export const ORIGIN_LABEL: Record<RecordOrigin, string> = {
  external: "External source",
  computed: "Produced by Nexora",
};
