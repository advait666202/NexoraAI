"""App database: consent store, evidence store and audit trail. Part A: Advait.

Neon Postgres (DATABASE_URL) holds our own app data; market data comes from
Bayanat through nexora/data/. When DATABASE_URL is empty, an in-memory store is
used instead (the in-memory checkpointer comes with the orchestrator).

    from nexora.store import get_store
    store = get_store()
    store.add_evidence(run_id, "market", research.evidence)
    store.list_evidence(run_id)

The Postgres tables are created when the store first opens (make_store). The script
`python -m nexora.store.create_tables` does the same by hand.
"""

from __future__ import annotations

from functools import lru_cache

from nexora.config import Settings, get_settings
from nexora.store.base import Store
from nexora.store.crypto import DecryptionError, EncryptionKeyError, GoalCipher, cipher_for
from nexora.store.db import open_pool
from nexora.store.memory import MemoryStore
from nexora.store.models import AuditEntry, EvidenceRecord, ToolCall
from nexora.store.postgres import PostgresStore

# Not named create_tables: that name is the script module, nexora.store.create_tables.
from nexora.store.tables import create_tables as _create_app_tables


def make_store(settings: Settings) -> Store:
    """The store these settings ask for. Checks the encryption key before any connection.

    With Postgres, the app tables are created here if they do not exist yet, the way the
    LangGraph checkpointer runs its own setup(). Every statement is IF NOT EXISTS, so this is
    safe on every start, and the database password never has to leave Vercel to set it up.
    """
    cipher = cipher_for(settings)
    if settings.use_memory_store:
        return MemoryStore(cipher)
    pool = open_pool(settings.database_url)
    with pool.connection() as conn:
        _create_app_tables(conn)
    return PostgresStore(pool, cipher)


@lru_cache(maxsize=1)
def get_store() -> Store:
    """The one store of this process. Every route and graph node uses this."""
    return make_store(get_settings())


__all__ = [
    "AuditEntry",
    "DecryptionError",
    "EncryptionKeyError",
    "EvidenceRecord",
    "GoalCipher",
    "MemoryStore",
    "PostgresStore",
    "Store",
    "ToolCall",
    "get_store",
    "make_store",
]
