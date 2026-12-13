"""The Postgres connection pool for DATABASE_URL (Neon). Part A: Advait.

One pool per process, shared by the stores and by the LangGraph checkpointer
(nexora/orchestrator/runs.py passes the store's pool to it). The connection
settings are the ones langgraph-checkpoint-postgres requires: autocommit, dict
rows and prepare_threshold=0.
"""

from __future__ import annotations

from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

MAX_CONNECTIONS = 5
CONNECT_TIMEOUT_SECONDS = 10.0


def open_pool(database_url: str) -> ConnectionPool:
    """Open a pool that connects on first use, so starting the API never waits on the database."""
    return ConnectionPool(
        conninfo=database_url,
        min_size=0,
        max_size=MAX_CONNECTIONS,
        timeout=CONNECT_TIMEOUT_SECONDS,
        # Neon closes idle connections; check each one before handing it out.
        check=ConnectionPool.check_connection,
        kwargs={"autocommit": True, "prepare_threshold": 0, "row_factory": dict_row},
        open=True,
    )
