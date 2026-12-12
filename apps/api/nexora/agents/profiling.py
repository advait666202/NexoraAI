"""Investor Profiling agent: validates the goal and returns InvestorProfile. Part A: Advait.

Placeholder: only the signature from docs/Nexora_AI_Tech_Stack.md, section 6.1.
Built after the shared schemas.
"""

from __future__ import annotations

from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from nexora.schemas import InvestorProfile, RunState


def run_profiling(state: RunState) -> InvestorProfile: ...
