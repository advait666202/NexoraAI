"""Create the app tables and the LangGraph checkpoint tables in Postgres. Part A: Advait.

From apps/api, with DATABASE_URL in your environment or in apps/api/.env.local:

    python -m nexora.store.create_tables

Safe to run again: tables that already exist are left as they are.
"""

from __future__ import annotations

import sys

import psycopg

from nexora.config import get_settings
from nexora.orchestrator.checkpoint import setup_checkpoint_tables
from nexora.store.tables import TABLES, create_tables


def main() -> int:
    settings = get_settings()
    if settings.use_memory_store:
        print(
            "DATABASE_URL is empty, so the API uses the in-memory store and there is "
            "nothing to create. Set DATABASE_URL (vercel env pull apps/api/.env.local) "
            "and run this again.",
            file=sys.stderr,
        )
        return 1
    with psycopg.connect(settings.database_url, autocommit=True) as conn:
        create_tables(conn)
        setup_checkpoint_tables(conn)
    print(
        f"Tables ready: {', '.join(TABLES)}, and the LangGraph checkpoint tables."
    )  # never print DATABASE_URL: it holds a password
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
