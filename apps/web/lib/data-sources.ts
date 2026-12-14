import type { Evidence } from "./api/types";

/**
 * Facts about where the run's data comes from, so every page labels it the same way.
 *
 * - Prices are daily DFM General Index closes from a file (docs/data-sources.md).
 * - News headlines come from NewsData.io (a fallback source), whose terms ask for
 *   attribution. News evidence records have source ids that start with "news:".
 */

export const NEWSDATA_HOME = "https://newsdata.io";

export function isNewsEvidence(record: Evidence): boolean {
  return record.source_id.startsWith("news:");
}
