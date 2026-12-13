"""The Postgres tables for the consent store, evidence store and audit trail. Part A: Advait.

Every statement is CREATE ... IF NOT EXISTS, so creating the tables twice is
safe. Run `python -m nexora.store.create_tables` to create them in the
DATABASE_URL database; that script also creates the LangGraph checkpoint
tables (nexora/orchestrator/checkpoint.py).
"""

from __future__ import annotations

from psycopg import Connection

# Only the goal inputs, encrypted (see crypto.py). No names, emails or other personal data.
CONSENT_STORE = """
CREATE TABLE IF NOT EXISTS consent_store (
    run_id         TEXT PRIMARY KEY,
    goal_encrypted BYTEA NOT NULL,
    consented_at   TIMESTAMPTZ NOT NULL
)"""

# One row per Evidence record per run. A source_id saved again for the same run
# (e.g. after a revision re-runs an agent) updates its row instead of adding one.
EVIDENCE_STORE = """
CREATE TABLE IF NOT EXISTS evidence_store (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    run_id       TEXT NOT NULL,
    agent        TEXT NOT NULL,
    source_id    TEXT NOT NULL,
    claim        TEXT NOT NULL,
    source_name  TEXT NOT NULL,
    publisher    TEXT NOT NULL,
    resource_id  TEXT,
    url          TEXT,
    retrieved_at TIMESTAMPTZ NOT NULL,
    data_date    DATE,
    UNIQUE (run_id, source_id)
)"""

# One row per graph node per run.
AUDIT_TRAIL = """
CREATE TABLE IF NOT EXISTS audit_trail (
    id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    run_id         TEXT NOT NULL,
    node           TEXT NOT NULL,
    model          TEXT,
    prompt_version TEXT,
    tool_calls     JSONB NOT NULL DEFAULT '[]'::jsonb,
    started_at     TIMESTAMPTZ NOT NULL,
    finished_at    TIMESTAMPTZ NOT NULL,
    CHECK (finished_at >= started_at)
)"""

AUDIT_TRAIL_RUN_INDEX = (
    "CREATE INDEX IF NOT EXISTS audit_trail_run_id_idx ON audit_trail (run_id, started_at)"
)

TABLES = ("consent_store", "evidence_store", "audit_trail")
STATEMENTS = (CONSENT_STORE, EVIDENCE_STORE, AUDIT_TRAIL, AUDIT_TRAIL_RUN_INDEX)


def create_tables(conn: Connection) -> None:
    """Create every app table that does not exist yet, in one transaction."""
    with conn.transaction():
        for statement in STATEMENTS:
            conn.execute(statement)
