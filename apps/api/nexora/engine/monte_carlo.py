"""Monte Carlo goal simulation. Part C: Alex. Also used by POST /api/v1/plan/preview.

Placeholder: only the signature from docs/Nexora_AI_Tech_Stack.md, section 6.1.
"""

from __future__ import annotations

from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from nexora.schemas import MonteCarloResult


def simulate(
    pv: float,
    monthly: float,
    annual_rate: float,
    inflation: float,
    years: int,
    volatility: float,
    goal: float,
    paths: int = 10_000,
    seed: int = 42,
) -> MonteCarloResult: ...
