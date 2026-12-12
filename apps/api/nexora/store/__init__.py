"""App database: connection, consent store, evidence store and audit trail. Part A: Advait.

Neon Postgres (DATABASE_URL) holds our own app data and the LangGraph
checkpoints; market data comes from Bayanat through nexora/data/. When
DATABASE_URL is empty, an in-memory store and checkpointer are used instead.

Built after the shared schemas, because the evidence store saves Evidence records.
"""
