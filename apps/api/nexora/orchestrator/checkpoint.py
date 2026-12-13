"""The LangGraph checkpointer: where each run's state lives between requests. Part A: Advait.

- No DATABASE_URL: an in-memory checkpointer. Runs last as long as the process, like the
  in-memory store.
- DATABASE_URL set: Postgres (langgraph-checkpoint-postgres), so any instance can read a run
  and resume it after the human review. It uses the store's connection pool. Its tables are
  created by `python -m nexora.store.create_tables`, and again (safely) on first use.

Every checkpoint is encrypted with AES-256-GCM before it is stored, because the run state
holds the goal inputs, which the consent store rule says are never saved in plain text. The
key is derived from GOAL_ENCRYPTION_KEY (HKDF, its own label), so it is never the consent
store's key itself. Only the Nexora schema classes may be read back from a checkpoint.
"""

from __future__ import annotations

import os
from typing import TYPE_CHECKING

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from langgraph.checkpoint.base import BaseCheckpointSaver
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.checkpoint.serde.base import CipherProtocol
from langgraph.checkpoint.serde.encrypted import EncryptedSerializer
from langgraph.checkpoint.serde.jsonplus import JsonPlusSerializer

import nexora.schemas  # noqa: F401  (imports every schema module, so all classes are listed)
from nexora.config import Settings
from nexora.schemas import NexoraModel
from nexora.store.crypto import KEY_BYTES, NONCE_BYTES, EncryptionKeyError, decode_key

if TYPE_CHECKING:
    from psycopg import Connection
    from psycopg_pool import ConnectionPool

CIPHER_NAME = "aesgcm"
KEY_LABEL = b"nexora-ai/langgraph-checkpoints/v1"


class CheckpointDecryptionError(RuntimeError):
    """A checkpoint could not be read: wrong key, unknown cipher, or changed bytes."""


class AesGcmCipher(CipherProtocol):
    """AES-256-GCM for LangGraph's EncryptedSerializer: nonce + ciphertext (with its tag)."""

    def __init__(self, key: bytes) -> None:
        if len(key) != KEY_BYTES:
            raise EncryptionKeyError("The checkpoint key must be 32 bytes.")
        self._aead = AESGCM(key)

    def encrypt(self, plaintext: bytes) -> tuple[str, bytes]:
        nonce = os.urandom(NONCE_BYTES)
        return CIPHER_NAME, nonce + self._aead.encrypt(nonce, plaintext, None)

    def decrypt(self, ciphername: str, ciphertext: bytes) -> bytes:
        if ciphername != CIPHER_NAME:
            raise CheckpointDecryptionError(f"Unknown checkpoint cipher {ciphername!r}.")
        try:
            return self._aead.decrypt(ciphertext[:NONCE_BYTES], ciphertext[NONCE_BYTES:], None)
        except (InvalidTag, ValueError):
            raise CheckpointDecryptionError("A checkpoint could not be decrypted.") from None


def derive_key(goal_key: bytes) -> bytes:
    """The checkpoint key, derived from the GOAL_ENCRYPTION_KEY bytes."""
    return HKDF(algorithm=hashes.SHA256(), length=KEY_BYTES, salt=None, info=KEY_LABEL).derive(
        goal_key
    )


def checkpoint_key(settings: Settings) -> bytes:
    """Same rule as the consent store: a key is required when DATABASE_URL is set."""
    if settings.goal_encryption_key:
        return derive_key(decode_key(settings.goal_encryption_key))
    if settings.use_memory_store:
        return AESGCM.generate_key(bit_length=KEY_BYTES * 8)  # runs vanish on restart anyway
    raise EncryptionKeyError(
        "GOAL_ENCRYPTION_KEY must be set when DATABASE_URL is set, "
        "because run checkpoints hold the goal inputs."
    )


def schema_types() -> list[tuple[str, str]]:
    """Every Nexora schema class, as (module, name): the only classes a checkpoint may hold."""
    found: set[tuple[str, str]] = set()
    pending: list[type] = [NexoraModel]
    while pending:
        cls = pending.pop()
        if cls.__module__.startswith("nexora.schemas."):
            found.add((cls.__module__, cls.__name__))
        pending.extend(cls.__subclasses__())
    return sorted(found)


def make_serde(key: bytes) -> EncryptedSerializer:
    return EncryptedSerializer(
        AesGcmCipher(key), JsonPlusSerializer(allowed_msgpack_modules=schema_types())
    )


def setup_checkpoint_tables(conn: Connection) -> None:
    """Create or migrate the LangGraph checkpoint tables. Safe to run again."""
    from langgraph.checkpoint.postgres import PostgresSaver

    PostgresSaver(conn).setup()


def make_checkpointer(
    settings: Settings, pool: ConnectionPool | None = None
) -> BaseCheckpointSaver:
    """The checkpointer these settings ask for, ready to use.

    Args:
        settings: DATABASE_URL picks Postgres; GOAL_ENCRYPTION_KEY gives the key.
        pool: The store's pool, to share it. A new pool is opened when it is None.
    """
    serde = make_serde(checkpoint_key(settings))
    if settings.use_memory_store:
        return InMemorySaver(serde=serde)

    from langgraph.checkpoint.postgres import PostgresSaver

    from nexora.store.db import open_pool

    saver = PostgresSaver(pool or open_pool(settings.database_url), serde=serde)
    saver.setup()  # creates or migrates the checkpoint tables; safe to run again
    return saver
