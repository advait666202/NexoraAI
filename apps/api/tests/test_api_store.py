"""Store tests: consent store, evidence store, audit trail and the encryption. Part A: Advait.

Every behaviour test runs twice: on the in-memory store, and on Postgres when
TEST_DATABASE_URL points at a throwaway database (CI starts one). Never point it
at the Neon database: the tests write rows and then delete them.
"""

from __future__ import annotations

import base64
import os
import uuid
from datetime import UTC, date, datetime, timedelta, timezone

import psycopg
import pytest
from pydantic import ValidationError

import nexora.store
from nexora.config import Settings
from nexora.schemas import Evidence, Goal
from nexora.store import (
    AuditEntry,
    DecryptionError,
    EncryptionKeyError,
    EvidenceRecord,
    GoalCipher,
    MemoryStore,
    PostgresStore,
    ToolCall,
    make_store,
)
from nexora.store import create_tables as create_tables_script
from nexora.store.crypto import cipher_for, decode_key
from nexora.store.db import open_pool
from nexora.store.tables import TABLES, create_tables

TEST_DATABASE_URL = os.environ.get("TEST_DATABASE_URL", "")
needs_postgres = pytest.mark.skipif(not TEST_DATABASE_URL, reason="TEST_DATABASE_URL is not set")

DUBAI = timezone(timedelta(hours=4))
T0 = datetime(2026, 12, 11, 9, 0, tzinfo=UTC)


def _key_text() -> str:
    return base64.urlsafe_b64encode(os.urandom(32)).decode()


def _run_id() -> str:
    return f"test-{uuid.uuid4()}"  # the Postgres fixture deletes every test- row afterwards


def _base_goal() -> Goal:
    return Goal(
        goal_type="business_expansion",
        target_amount=1_000_000,
        years=20,
        current_savings=50_000,
        monthly_saving=2_500,
        risk_comfort="balanced",
        exclusions=["tobacco"],
    )


def _evidence(source_id: str, claim: str = "ADNOCDIST closed at AED 4.12") -> Evidence:
    return Evidence(
        source_id=source_id,
        claim=claim,
        source_name="Real-time market data",
        publisher="Abu Dhabi Securities Exchange (ADX)",
        resource_id="00000000-0000-0000-0000-000000000001",
        url="https://bayanat.ae/en/Real-Time-Data",
        retrieved_at=T0,
        data_date=date(2026, 12, 11),
    )


def _audit(run_id: str, node: str, start_minute: int) -> AuditEntry:
    started = T0 + timedelta(minutes=start_minute)
    return AuditEntry(
        run_id=run_id,
        node=node,
        tool_calls=[ToolCall(name="bayanat.get_resource", resource_id="guid-1")],
        started_at=started,
        finished_at=started + timedelta(seconds=3),
    )


def _delete_test_rows(pool) -> None:
    with pool.connection() as conn:
        for table in TABLES:
            conn.execute(f"DELETE FROM {table} WHERE run_id LIKE 'test-%'")


@pytest.fixture
def pg_pool():
    if not TEST_DATABASE_URL:
        pytest.skip("TEST_DATABASE_URL is not set")
    pool = open_pool(TEST_DATABASE_URL)
    with pool.connection() as conn:
        create_tables(conn)
    yield pool
    _delete_test_rows(pool)
    pool.close()


@pytest.fixture(params=["memory", "postgres"])
def store(request):
    cipher = GoalCipher(os.urandom(32))
    if request.param == "memory":
        return MemoryStore(cipher)
    return PostgresStore(request.getfixturevalue("pg_pool"), cipher)


# --- consent store -------------------------------------------------------------


def test_goal_round_trip(store):
    run_id = _run_id()
    store.save_goal(run_id, _base_goal())

    assert store.load_goal(run_id) == _base_goal()


def test_goal_keeps_which_fields_were_left_out(store):
    run_id = _run_id()
    store.save_goal(
        run_id,
        Goal(goal_type="education", target_amount=1_000_000, years=20, risk_comfort="bold"),
    )

    loaded = store.load_goal(run_id)

    assert loaded.goal_type == "education"
    assert loaded.model_fields_set == {"goal_type", "target_amount", "years", "risk_comfort"}


def test_unknown_run_has_no_goal(store):
    assert store.load_goal(_run_id()) is None


def test_saving_a_goal_again_replaces_it(store):
    run_id = _run_id()
    store.save_goal(run_id, _base_goal())
    store.save_goal(run_id, _base_goal().model_copy(update={"years": 25}))

    assert store.load_goal(run_id).years == 25


def test_delete_goal_withdraws_it(store):
    run_id = _run_id()
    store.save_goal(run_id, _base_goal())

    assert store.delete_goal(run_id) is True
    assert store.load_goal(run_id) is None
    assert store.delete_goal(run_id) is False


# --- evidence store ------------------------------------------------------------


def test_evidence_round_trip_keeps_order_run_and_agent(store):
    run_id = _run_id()
    store.add_evidence(run_id, "market", [_evidence("adx:1"), _evidence("adx:2")])
    store.add_evidence(run_id, "fundamental", [_evidence("sca:1")])

    records = store.list_evidence(run_id)

    assert [(r.source_id, r.agent, r.run_id) for r in records] == [
        ("adx:1", "market", run_id),
        ("adx:2", "market", run_id),
        ("sca:1", "fundamental", run_id),
    ]
    assert records[0] == EvidenceRecord.from_evidence(_evidence("adx:1"), run_id, "market")


def test_evidence_saved_again_updates_instead_of_duplicating(store):
    run_id = _run_id()
    store.add_evidence(run_id, "market", [_evidence("adx:1"), _evidence("adx:2")])
    store.add_evidence(run_id, "market", [_evidence("adx:1", claim="ADNOCDIST closed at 4.20")])

    records = store.list_evidence(run_id)

    assert [r.source_id for r in records] == ["adx:1", "adx:2"]
    assert records[0].claim == "ADNOCDIST closed at 4.20"


def test_evidence_of_other_runs_is_kept_apart(store):
    first, second = _run_id(), _run_id()
    store.add_evidence(first, "market", [_evidence("adx:1")])
    store.add_evidence(second, "news", [])

    assert [r.source_id for r in store.list_evidence(first)] == ["adx:1"]
    assert store.list_evidence(second) == []


def test_evidence_times_come_back_in_utc(store):
    run_id = _run_id()
    in_dubai = _evidence("adx:1").model_copy(update={"retrieved_at": T0.astimezone(DUBAI)})
    store.add_evidence(run_id, "market", [in_dubai])

    retrieved_at = store.list_evidence(run_id)[0].retrieved_at

    assert retrieved_at == T0
    assert retrieved_at.utcoffset() == timedelta(0)


# --- audit trail ---------------------------------------------------------------


def test_audit_entries_come_back_oldest_start_first(store):
    run_id = _run_id()
    store.add_audit_entry(_audit(run_id, "risk", start_minute=2))
    store.add_audit_entry(_audit(run_id, "profiling", start_minute=0))
    store.add_audit_entry(_audit(_run_id(), "market", start_minute=1))

    entries = store.list_audit_entries(run_id)

    assert [e.node for e in entries] == ["profiling", "risk"]
    assert entries[0] == _audit(run_id, "profiling", start_minute=0)


def test_audit_entry_keeps_model_and_prompt_version(store):
    run_id = _run_id()
    entry = _audit(run_id, "news", 0).model_copy(
        update={"model": "provider/model", "prompt_version": "news-v1", "tool_calls": []}
    )
    store.add_audit_entry(entry)

    assert store.list_audit_entries(run_id) == [entry]


def test_audit_entry_cannot_finish_before_it_starts():
    with pytest.raises(ValidationError):
        AuditEntry(run_id="r", node="market", started_at=T0, finished_at=T0 - timedelta(1))


def test_audit_entry_needs_time_zones():
    with pytest.raises(ValidationError):
        AuditEntry(run_id="r", node="market", started_at=datetime(2026, 1, 1), finished_at=T0)


def test_evidence_record_needs_a_known_agent():
    with pytest.raises(ValidationError):
        EvidenceRecord.from_evidence(_evidence("adx:1"), "r", "quality_gate")


# --- encryption ----------------------------------------------------------------


def test_ciphertext_holds_no_goal_values():
    token = GoalCipher(os.urandom(32)).encrypt(_base_goal(), "run-1")

    for plain in (b"1000000", b"50000", b"2500", b"balanced", b"tobacco"):
        assert plain not in token


def test_same_goal_encrypts_differently_each_time():
    cipher = GoalCipher(os.urandom(32))

    assert cipher.encrypt(_base_goal(), "run-1") != cipher.encrypt(_base_goal(), "run-1")


def test_goal_cannot_be_read_under_another_run_id():
    cipher = GoalCipher(os.urandom(32))
    token = cipher.encrypt(_base_goal(), "run-1")

    with pytest.raises(DecryptionError):
        cipher.decrypt(token, "run-2")


def test_goal_cannot_be_read_with_another_key():
    token = GoalCipher(os.urandom(32)).encrypt(_base_goal(), "run-1")

    with pytest.raises(DecryptionError):
        GoalCipher(os.urandom(32)).decrypt(token, "run-1")


@pytest.mark.parametrize("damage", ["flip", "truncate"])
def test_changed_ciphertext_is_detected(damage):
    cipher = GoalCipher(os.urandom(32))
    token = cipher.encrypt(_base_goal(), "run-1")
    broken = token[:-1] + bytes([token[-1] ^ 1]) if damage == "flip" else token[:5]

    with pytest.raises(DecryptionError):
        cipher.decrypt(broken, "run-1")


def test_decode_key_accepts_a_generated_key():
    assert len(decode_key(_key_text())) == 32


@pytest.mark.parametrize("bad", ["not base64 !", base64.urlsafe_b64encode(b"short").decode()])
def test_decode_key_rejects_bad_keys_without_echoing_them(bad):
    with pytest.raises(EncryptionKeyError) as error:
        decode_key(bad)

    assert bad not in str(error.value)


def test_configured_key_is_used():
    settings = Settings(goal_encryption_key=_key_text())
    token = cipher_for(settings).encrypt(_base_goal(), "run-1")

    assert cipher_for(settings).decrypt(token, "run-1") == _base_goal()


def test_memory_store_without_a_key_uses_a_fresh_key():
    store = make_store(Settings())
    run_id = _run_id()
    store.save_goal(run_id, _base_goal())

    assert isinstance(store, MemoryStore)
    assert store.load_goal(run_id) == _base_goal()


def test_postgres_without_a_key_is_refused_before_connecting():
    settings = Settings(database_url="postgresql://nobody@127.0.0.1:1/none")

    with pytest.raises(EncryptionKeyError):
        make_store(settings)


# --- Postgres only -------------------------------------------------------------


@needs_postgres
def test_postgres_holds_only_ciphertext_in_the_consent_store(pg_pool):
    store = PostgresStore(pg_pool, GoalCipher(os.urandom(32)))
    run_id = _run_id()
    store.save_goal(run_id, _base_goal())

    with pg_pool.connection() as conn:
        columns = conn.execute(
            "SELECT column_name FROM information_schema.columns WHERE table_name = 'consent_store'"
        ).fetchall()
        row = conn.execute(
            "SELECT goal_encrypted FROM consent_store WHERE run_id = %s", (run_id,)
        ).fetchone()

    assert {c["column_name"] for c in columns} == {"run_id", "goal_encrypted", "consented_at"}
    assert b"1000000" not in row["goal_encrypted"]
    assert b"balanced" not in row["goal_encrypted"]


class _RecordingConnection:
    """Stands in for a psycopg connection: records the SQL instead of running it."""

    def __init__(self) -> None:
        self.statements: list[str] = []

    def transaction(self):
        from contextlib import nullcontext

        return nullcontext()

    def execute(self, statement: str) -> None:
        self.statements.append(statement)


class _RecordingPool:
    def __init__(self) -> None:
        self.conn = _RecordingConnection()

    def connection(self):
        from contextlib import nullcontext

        return nullcontext(self.conn)


def test_make_store_creates_the_app_tables_when_it_opens_postgres(monkeypatch):
    # No database needed: the pool records the SQL. The real tables are checked below
    # against TEST_DATABASE_URL in CI.
    pool = _RecordingPool()
    monkeypatch.setattr(nexora.store, "open_pool", lambda url: pool)
    settings = Settings(database_url="postgresql://example/db", goal_encryption_key=_key_text())

    store = make_store(settings)

    assert isinstance(store, PostgresStore)
    created = " ".join(pool.conn.statements)
    for table in TABLES:
        assert f"CREATE TABLE IF NOT EXISTS {table}" in created
    assert all("IF NOT EXISTS" in statement for statement in pool.conn.statements)


@needs_postgres
def test_make_store_uses_postgres_when_database_url_is_set(monkeypatch, pg_pool):
    urls = []
    monkeypatch.setattr(nexora.store, "open_pool", lambda url: urls.append(url) or pg_pool)
    settings = Settings(database_url=TEST_DATABASE_URL, goal_encryption_key=_key_text())
    store = make_store(settings)
    run_id = _run_id()
    store.save_goal(run_id, _base_goal())

    assert isinstance(store, PostgresStore)
    assert urls == [TEST_DATABASE_URL]
    assert make_store(settings).load_goal(run_id) == _base_goal()  # same key, new process


@needs_postgres
def test_create_tables_script_is_safe_to_run_twice(monkeypatch, capsys, pg_pool):
    monkeypatch.setattr(
        create_tables_script, "get_settings", lambda: Settings(database_url=TEST_DATABASE_URL)
    )

    assert create_tables_script.main() == 0
    assert create_tables_script.main() == 0
    assert "consent_store, evidence_store, audit_trail" in capsys.readouterr().out


def test_create_tables_script_needs_database_url(monkeypatch, capsys):
    monkeypatch.setattr(create_tables_script, "get_settings", lambda: Settings())

    assert create_tables_script.main() == 1
    assert "DATABASE_URL is empty" in capsys.readouterr().err


def test_create_tables_script_never_prints_the_database_url(monkeypatch, capsys):
    url = "postgresql://user:secret-db@127.0.0.1:1/none"
    monkeypatch.setattr(create_tables_script, "get_settings", lambda: Settings(database_url=url))

    with pytest.raises(psycopg.OperationalError):
        create_tables_script.main()

    out = capsys.readouterr()
    assert "secret-db" not in out.out + out.err
