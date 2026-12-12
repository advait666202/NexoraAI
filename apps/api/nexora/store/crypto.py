"""Encryption for the consent store, so goal inputs are never saved in plain text. Part A: Advait.

AES-256-GCM (from the cryptography package), with the run id as associated
data: a saved goal can be read back only for the run it was saved under, and
any change to the stored bytes is detected.

The key is GOAL_ENCRYPTION_KEY: 32 random bytes in URL-safe base64. Make one with
    python -c "import base64, os; print(base64.urlsafe_b64encode(os.urandom(32)).decode())"
and keep it in Vercel and your own .env.local, never in code. Losing the key
means the saved goals can no longer be read.
"""

from __future__ import annotations

import base64
import binascii
import os

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from nexora.config import Settings
from nexora.schemas import Goal

KEY_BYTES = 32
NONCE_BYTES = 12


class EncryptionKeyError(RuntimeError):
    """GOAL_ENCRYPTION_KEY is missing, or is not 32 bytes of URL-safe base64."""


class DecryptionError(RuntimeError):
    """A saved goal could not be read: wrong key, wrong run id, or changed bytes."""


def decode_key(value: str) -> bytes:
    """Turn the GOAL_ENCRYPTION_KEY text into key bytes. Errors never repeat the value."""
    try:
        key = base64.b64decode(value.encode("ascii"), altchars=b"-_", validate=True)
    except (binascii.Error, UnicodeEncodeError):
        raise EncryptionKeyError("GOAL_ENCRYPTION_KEY is not URL-safe base64.") from None
    if len(key) != KEY_BYTES:
        raise EncryptionKeyError("GOAL_ENCRYPTION_KEY must decode to exactly 32 bytes.")
    return key


class GoalCipher:
    """Encrypts a Goal for one run, and decrypts it again for the same run."""

    def __init__(self, key: bytes) -> None:
        if len(key) != KEY_BYTES:
            raise EncryptionKeyError("The goal encryption key must be 32 bytes.")
        self._aead = AESGCM(key)

    def encrypt(self, goal: Goal, run_id: str) -> bytes:
        """Return nonce + ciphertext. Fields the investor left out stay left out."""
        nonce = os.urandom(NONCE_BYTES)
        plaintext = goal.model_dump_json(exclude_unset=True).encode()
        return nonce + self._aead.encrypt(nonce, plaintext, run_id.encode())

    def decrypt(self, token: bytes, run_id: str) -> Goal:
        nonce, ciphertext = token[:NONCE_BYTES], token[NONCE_BYTES:]
        try:
            plaintext = self._aead.decrypt(nonce, ciphertext, run_id.encode())
        except (InvalidTag, ValueError):  # ValueError: too short to hold a nonce
            raise DecryptionError(f"The saved goal for run {run_id} cannot be read.") from None
        return Goal.model_validate_json(plaintext)


def cipher_for(settings: Settings) -> GoalCipher:
    """The cipher for this process.

    With DATABASE_URL set, GOAL_ENCRYPTION_KEY is required: goals are never saved
    unencrypted. With the in-memory store and no key, a fresh random key is used;
    the goals disappear on restart anyway.
    """
    if settings.goal_encryption_key:
        return GoalCipher(decode_key(settings.goal_encryption_key))
    if settings.use_memory_store:
        return GoalCipher(AESGCM.generate_key(bit_length=KEY_BYTES * 8))
    raise EncryptionKeyError(
        "GOAL_ENCRYPTION_KEY must be set when DATABASE_URL is set, "
        "because the consent store never saves goal inputs in plain text."
    )
