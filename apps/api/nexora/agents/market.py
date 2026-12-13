"""Market Research agent: ADX and DFM prices, inflation and rates. Part A: Advait (data session).

Signature from docs/Nexora_AI_Tech_Stack.md, section 6.1. The Bayanat connectors
(nexora/data/, section 3A) are not built yet, so this agent fetches nothing. It returns an
empty MarketResearch whose coverage_gaps say so in plain words. It never invents a price,
a rate or a series: the quality gate and the critic report the gap, and the risk step
falls back to the planning assumptions.
"""

from __future__ import annotations

from nexora.schemas import MarketResearch, RunState

PRICES_GAP = (
    "ADX and DFM prices: the Bayanat market data connector is not built yet, "
    "so no prices were fetched."
)
MACRO_GAP = (
    "UAE inflation and interest rates: not fetched yet, so the plan uses Nexora's "
    "planning assumptions."
)


def run_market(state: RunState) -> MarketResearch:
    """Prices and macro series for the run. Today: none, with the reason."""
    del state  # Nothing to read until a connector exists.
    return MarketResearch(coverage_gaps=[PRICES_GAP, MACRO_GAP])
