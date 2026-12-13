"""Fundamental Research agent: SCA and exchange company facts. Part A: Advait (data session).

Signature from docs/Nexora_AI_Tech_Stack.md, section 6.1. The Bayanat connectors are not
built yet, so this agent fetches nothing and says so in coverage_gaps. It never invents
company facts or financials (section 3A.3).
"""

from __future__ import annotations

from nexora.schemas import FundamentalAnalysis, RunState

COMPANY_GAP = (
    "Company facts (SCA licences, listings and violations): the Bayanat connector is not "
    "built yet, so none were fetched."
)


def run_fundamental(state: RunState) -> FundamentalAnalysis:
    """Company facts for the candidate issuers. Today: none, with the reason."""
    del state
    return FundamentalAnalysis(coverage_gaps=[COMPANY_GAP])
