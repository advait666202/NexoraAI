"""Portfolio Strategy agent: constrained allocation options tested against the goal. Part C: Alex.

Placeholder: only the signature from docs/Nexora_AI_Tech_Stack.md, section 6.1.
Alex writes the agent here; the orchestrator calls the stub in
agents/stubs.py until then.
"""

from __future__ import annotations

from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from nexora.schemas import RunState, StrategyCandidates


def run_portfolio(state: RunState) -> StrategyCandidates: ...
