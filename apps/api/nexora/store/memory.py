"""The in-memory store, used when DATABASE_URL is empty. Part A: Advait.

Everything lives in this process and is gone after a restart, so it suits
local development and tests only. Goals are still encrypted, so both stores
take the same path. A lock keeps parallel graph branches from clashing.
"""

from __future__ import annotations

import threading
from collections.abc import Sequence
from datetime import UTC, datetime

from nexora.schemas import AgentName, Evidence, Goal
from nexora.store.crypto import GoalCipher
from nexora.store.models import AuditEntry, EvidenceRecord


class MemoryStore:
    def __init__(self, cipher: GoalCipher) -> None:
        self._cipher = cipher
        self._lock = threading.Lock()
        self._goals: dict[str, tuple[bytes, datetime]] = {}  # run_id -> (ciphertext, consented_at)
        self._evidence: dict[str, dict[str, EvidenceRecord]] = {}  # run_id -> source_id -> record
        self._audit: dict[str, list[AuditEntry]] = {}

    def save_goal(self, run_id: str, goal: Goal) -> None:
        token = self._cipher.encrypt(goal, run_id)
        with self._lock:
            self._goals[run_id] = (token, datetime.now(UTC))

    def load_goal(self, run_id: str) -> Goal | None:
        with self._lock:
            saved = self._goals.get(run_id)
        return None if saved is None else self._cipher.decrypt(saved[0], run_id)

    def delete_goal(self, run_id: str) -> bool:
        with self._lock:
            return self._goals.pop(run_id, None) is not None

    def add_evidence(self, run_id: str, agent: AgentName, evidence: Sequence[Evidence]) -> None:
        records = [EvidenceRecord.from_evidence(item, run_id, agent) for item in evidence]
        with self._lock:
            saved = self._evidence.setdefault(run_id, {})
            for record in records:
                saved[record.source_id] = record  # an existing key keeps its place

    def list_evidence(self, run_id: str) -> list[EvidenceRecord]:
        with self._lock:
            return list(self._evidence.get(run_id, {}).values())

    def add_audit_entry(self, entry: AuditEntry) -> None:
        with self._lock:
            entries = self._audit.setdefault(entry.run_id, [])
            entries.append(entry)
            entries.sort(key=lambda saved: saved.started_at)  # stable: ties keep their order

    def list_audit_entries(self, run_id: str) -> list[AuditEntry]:
        with self._lock:
            return list(self._audit.get(run_id, []))
