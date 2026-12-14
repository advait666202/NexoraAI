import type { Evidence, RiskMetrics, StrategyCandidates, MarketResearch } from "./api/types";

/**
 * Facts about where the run's data comes from, so every page labels it the same way.
 *
 * - The price history is ONE synthetic series from the Market Research agent: there is no
 *   open ADX or DFM price feed (docs/data-sources.md). Its symbol is "SYNTHETIC-SERIES";
 *   any symbol with "synthetic" in it is treated the same way.
 * - News headlines come from NewsData.io (a fallback source), whose terms ask for
 *   attribution. News evidence records have source ids that start with "news:".
 */

export const NEWSDATA_HOME = "https://newsdata.io";

const SYNTHETIC = /synthetic/i;

export function isSyntheticSymbol(symbol: string | null | undefined): boolean {
  return Boolean(symbol && SYNTHETIC.test(symbol));
}

/** The synthetic series symbols behind a run's figures, each once. */
export function syntheticSymbols(parts: {
  risk?: RiskMetrics | null;
  strategy?: StrategyCandidates | null;
  market?: MarketResearch | null;
}): string[] {
  const { risk, strategy, market } = parts;
  const symbols = [
    risk?.volatility_model?.series,
    ...(strategy ? [...strategy.options, strategy.benchmark].flatMap((option) => Object.keys(option.weights)) : []),
    ...(market ? [...market.benchmarks, ...market.assets].map((series) => series.symbol) : []),
  ];
  return [...new Set(symbols.filter(isSyntheticSymbol) as string[])];
}

export function isNewsEvidence(record: Evidence): boolean {
  return record.source_id.startsWith("news:");
}
