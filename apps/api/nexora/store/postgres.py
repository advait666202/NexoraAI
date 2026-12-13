"""The Postgres store (Neon), used when DATABASE_URL is set. Part A: Advait.

The tables are in tables.py. Goals are encrypted in Python before they are
sent, so the database never sees them in plain text.
"""

from __future__ import annotations

from collections.abc import Sequence
from datetime import UTC, datetime

from psycopg.types.json import Jsonb
from psycopg_pool import ConnectionPool

from nexora.schemas import AgentName, Evidence, Goal
from nexora.store.crypto import GoalCipher
from nexora.store.models import AuditEntry, EvidenceRecord

_SAVE_GOAL = """
INSERT INTO consent_store (run_id, goal_encrypted, consented_at) VALUES (%s, %s, %s)
ON CONFLICT (run_id) DO UPDATE
SET goal_encrypted = EXCLUDED.goal_encrypted, consented_at = EXCLUDED.consented_at
"""
_LOAD_GOAL = "SELECT goal_encrypted FROM consent_store WHERE run_id = %s"
_DELETE_GOAL = "DELETE FROM consent_store WHERE run_id = %s"

_EVIDENCE_COLUMNS = (
    "run_id, agent, source_id, claim, source_name, publisher, "
    "resource_id, url, retrieved_at, data_date"
)
_ADD_EVIDENCE = f"""
INSERT INTO evidence_store ({_EVIDENCE_COLUMNS})
VALUES (%(run_id)s, %(agent)s, %(source_id)s, %(claim)s, %(source_name)s, %(publisher)s,
        %(resource_id)s, %(url)s, %(retrieved_at)s, %(data_date)s)
ON CONFLICT (run_id, source_id) DO UPDATE
SET agent = EXCLUDED.agent, claim = EXCLUDED.claim, source_name = EXCLUDED.source_name,
    publisher = EXCLUDED.publisher, resource_id = EXCLUDED.resource_id, url = EXCLUDED.url,
    retrieved_at = EXCLUDED.retrieved_at, data_date = EXCLUDED.data_date
"""
_LIST_EVIDENCE = f"SELECT {_EVIDENCE_COLUMNS} FROM evidence_store WHERE run_id = %s ORDER BY id"

_AUDIT_COLUMNS = "run_id, node, model, prompt_version, tool_calls, started_at, finished_at"
_ADD_AUDIT = f"""
INSERT INTO audit_trail ({_AUDIT_COLUMNS})
VALUES (%(run_id)s, %(node)s, %(model)s, %(prompt_version)s, %(tool_calls)s,
        %(started_at)s, %(finished_at)s)
"""
_LIST_AUDIT = f"SELECT {_AUDIT_COLUMNS} FROM audit_trail WHERE run_id = %s ORDER BY started_at, id"


class PostgresStore:
    def __init__(self, pool: ConnectionPool, cipher: GoalCipher) -> None:
        self._pool = pool
        self._cipher = cipher

    @property
    def pool(self) -> ConnectionPool:
        """The connection pool, shared with the LangGraph checkpointer."""
        return self._pool

    def save_goal(self, run_id: str, goal: Goal) -> None:
        token = self._cipher.encrypt(goal, run_id)
        with self._pool.connection() as conn:
            conn.execute(_SAVE_GOAL, (run_id, token, datetime.now(UTC)))

    def load_goal(self, run_id: str) -> Goal | None:
        with self._pool.connection() as conn:
            row = conn.execute(_LOAD_GOAL, (run_id,)).fetchone()
        return None if row is None else self._cipher.decrypt(row["goal_encrypted"], run_id)

    def delete_goal(self, run_id: str) -> bool:
        with self._pool.connection() as conn:
            return conn.execute(_DELETE_GOAL, (run_id,)).rowcount > 0

    def add_evidence(self, run_id: str, agent: AgentName, evidence: Sequence[Evidence]) -> None:
        rows = [EvidenceRecord.from_evidence(item, run_id, agent).model_dump() for item in evidence]
        if not rows:
            return
        with self._pool.connection() as conn, conn.transaction(), conn.cursor() as cursor:
            cursor.executemany(_ADD_EVIDENCE, rows)

    def list_evidence(self, run_id: str) -> list[EvidenceRecord]:
        with self._pool.connection() as conn:
            rows = conn.execute(_LIST_EVIDENCE, (run_id,)).fetchall()
        return [EvidenceRecord.model_validate(row) for row in rows]

    def add_audit_entry(self, entry: AuditEntry) -> None:
        row = entry.model_dump()
        row["tool_calls"] = Jsonb(row["tool_calls"])
        with self._pool.connection() as conn:
            conn.execute(_ADD_AUDIT, row)

    def list_audit_entries(self, run_id: str) -> list[AuditEntry]:
        with self._pool.connection() as conn:
            rows = conn.execute(_LIST_AUDIT, (run_id,)).fetchall()
        return [AuditEntry.model_validate(row) for row in rows]
