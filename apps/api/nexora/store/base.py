"""What every store offers. MemoryStore and PostgresStore both match it. Part A: Advait."""

from __future__ import annotations

from collections.abc import Sequence
from typing import Protocol

from nexora.schemas import AgentName, Evidence, Goal
from nexora.store.models import AuditEntry, EvidenceRecord


class Store(Protocol):
    """Consent store, evidence store and audit trail, behind one interface."""

    # Consent store: only the goal inputs, encrypted.
    def save_goal(self, run_id: str, goal: Goal) -> None:
        """Save the goal for a run, encrypted. Saving again replaces it."""
        ...

    def load_goal(self, run_id: str) -> Goal | None:
        """The run's goal, or None if none is saved."""
        ...

    def delete_goal(self, run_id: str) -> bool:
        """Remove the run's goal, e.g. when consent is withdrawn. True if one was removed."""
        ...

    # Evidence store.
    def add_evidence(self, run_id: str, agent: AgentName, evidence: Sequence[Evidence]) -> None:
        """Save an agent's evidence for a run. A source_id saved again updates its record."""
        ...

    def list_evidence(self, run_id: str) -> list[EvidenceRecord]:
        """Every evidence record of a run, in the order first saved."""
        ...

    # Audit trail.
    def add_audit_entry(self, entry: AuditEntry) -> None:
        """Record one node run."""
        ...

    def list_audit_entries(self, run_id: str) -> list[AuditEntry]:
        """Every audit entry of a run, oldest start first."""
        ...
