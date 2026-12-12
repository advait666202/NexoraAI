"""Market Research agent: ADX and DFM prices, inflation and macro series. Part A: Advait.

Placeholder: only the signature from docs/Nexora_AI_Tech_Stack.md, section 6.1.
Built in the data session (Advait); the orchestrator calls the stub in
agents/stubs.py until then.
"""

from __future__ import annotations

from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from nexora.schemas import MarketResearch, RunState


def run_market(state: RunState) -> MarketResearch: ...
