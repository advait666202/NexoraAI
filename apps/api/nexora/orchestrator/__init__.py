"""LangGraph orchestrator. Part A: Advait.

The graph: profiling, then market, fundamental and news research in parallel,
the quality-gate node, risk, portfolio, the critic with at most one revision,
interrupt() for human review, then the report. It calls the stubs in
agents/stubs.py until each real agent is merged.

Built after the shared schemas, because it runs on RunState.
"""

from nexora.orchestrator.graph import (
    AgentNotBuiltError,
    DecisionRejectedError,
    ReportNotReadyError,
    RunNotFoundError,
    decide,
    get_graph,
    get_report,
    get_run,
    list_evidence,
    start_run,
)

__all__ = [
    "AgentNotBuiltError",
    "DecisionRejectedError",
    "ReportNotReadyError",
    "RunNotFoundError",
    "decide",
    "get_graph",
    "get_report",
    "get_run",
    "list_evidence",
    "start_run",
]
