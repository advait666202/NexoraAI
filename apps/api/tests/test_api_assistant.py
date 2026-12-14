"""Tests for POST /api/v1/assistant/messages and the nexora.assistant package."""

from __future__ import annotations

import json
import re
from datetime import UTC, datetime

import pytest
from fastapi.testclient import TestClient

import main
from nexora.assistant import SlidingWindowLimiter, answer, basics, client_key, route
from nexora.assistant.phrasing import acceptable, explain, redact
from nexora.assistant.tools import read_run
from nexora.config import Settings
from nexora.plan import preview_plan
from nexora.schemas import AssistantRequest, Evidence, Goal
from nexora.store import make_store

URL = "/api/v1/assistant/messages"
NOW = datetime(2026, 12, 13, 9, 30, tzinfo=UTC)
GOAL = {
    "goal_type": "retirement",
    "target_amount": 1_000_000,
    "years": 20,
    "current_savings": 50_000,
    "monthly_saving": 2_500,
    "risk_comfort": "balanced",
}

client = TestClient(main.app)


@pytest.fixture(autouse=True)
def _fresh_limiter() -> None:
    main.assistant_limiter.reset()


def ask(question: str, **extra: object) -> dict:
    body = {"goal": GOAL, "messages": [{"role": "user", "content": question}], **extra}
    response = client.post(URL, json=body)
    assert response.status_code == 200, response.text
    return response.json()


def request_for(question: str, **extra: object) -> AssistantRequest:
    return AssistantRequest.model_validate(
        {"goal": GOAL, "messages": [{"role": "user", "content": question}], **extra}
    )


def assert_every_figure_is_cited(reply: dict) -> None:
    cited = {citation["evidence_id"] for citation in reply["citations"]}
    for figure in reply["figures"]:
        assert figure["source"] == "engine"
        assert figure["evidence_id"] in cited
    for citation in reply["citations"]:
        assert citation["source"] and citation["claim"] and citation["date"]


# --- topics and figures ------------------------------------------------------------


def test_goal_question_returns_preview_figures_with_evidence() -> None:
    reply = ask("What are my chances of reaching my goal?")
    preview = preview_plan(Goal.model_validate(GOAL))
    assert reply["topic"] == "goals"
    values = {figure["label"]: figure["value"] for figure in reply["figures"]}
    assert values["Chance of reaching your goal in today's money"] == preview.p_goal_real
    assert values["Chance of reaching your goal before inflation"] == preview.p_goal_nominal
    assert values["Monthly saving needed for your goal"] == preview.required_monthly_saving
    assert "25%" in reply["text"] and "43%" in reply["text"]
    assert "4.18%" in reply["text"] and "1.25%" in reply["text"]
    assert reply["agents_used"] == ["topic_router", "engine_tvm", "engine_monte_carlo"]
    assert reply["llm_used"] is False
    assert_every_figure_is_cited(reply)


def test_invest_or_wait_compares_four_options_on_the_engine() -> None:
    reply = ask("Should I invest now or phase in?")
    assert reply["topic"] == "invest_or_wait"
    assert [option["key"] for option in reply["options"]] == [
        "invest_now",
        "phase_in",
        "wait",
        "reserve_first",
    ]
    assert all(option["trade_off"] for option in reply["options"])
    assert len(reply["figures"]) == 12
    invest_now = [f for f in reply["figures"] if f["option"] == "invest_now"]
    assert invest_now[0]["value"] == preview_plan(Goal.model_validate(GOAL)).p_goal_real
    assert "engine_timing" in reply["agents_used"]
    assert "not a recommendation" in reply["text"]
    assert_every_figure_is_cited(reply)


def test_emergency_fund_goal_gets_a_liquidity_note() -> None:
    goal = {**GOAL, "goal_type": "emergency_fund"}
    body = {"goal": goal, "messages": [{"role": "user", "content": "Invest now or wait?"}]}
    reply = client.post(URL, json=body).json()
    assert "emergency fund" in reply["text"]
    assert "Should I build a cash reserve first?" not in reply["suggestions"]


@pytest.mark.parametrize(
    ("question", "label"),
    [
        ("How much would I need to save each month?", "Monthly saving needed for your goal"),
        ("What return would my goal need?", "Annual return your goal needs with your savings"),
        (
            "How long until my balance reaches the goal?",
            "Years until your balance first reaches the goal amount, before inflation",
        ),
    ],
)
def test_tvm_questions_return_the_matching_engine_figure(question: str, label: str) -> None:
    reply = ask(question)
    assert reply["topic"] == "tvm"
    assert [figure["label"] for figure in reply["figures"]] == [label]
    assert_every_figure_is_cited(reply)


def test_required_return_is_a_rate_and_crossing_is_in_years() -> None:
    figures = {f["label"]: f for f in ask("Explain compound interest for my plan")["figures"]}
    assert figures["Annual return your goal needs with your savings"]["unit"] == "rate"
    assert figures["Annual return your goal needs with your savings"]["value"] == pytest.approx(
        0.0577, abs=0.001
    )
    crossing = figures["Years until your balance first reaches the goal amount, before inflation"]
    assert crossing["unit"] == "years"
    assert crossing["value"] == pytest.approx(19.333, abs=0.001)


def test_datasets_and_news_never_invent_data() -> None:
    datasets = ask("What data does Nexora use?")
    assert datasets["topic"] == "datasets"
    assert datasets["figures"] == [] and datasets["citations"] == []
    assert "not connected yet" in datasets["text"]
    assert "daily closes from a file downloaded from DFM" in datasets["text"]
    assert "https://bayanat.ae/en/Real-Time-Data" in datasets["text"]

    news = ask("Is there any news about the market?")
    assert news["topic"] == "news"
    assert news["figures"] == [] and news["citations"] == []
    assert "This chat does not fetch news" in news["text"]


def test_agent_evaluations_without_a_run_say_there_is_none() -> None:
    reply = ask("How did the agents review my plan?")
    assert reply["topic"] == "agent_evals"
    assert "no full analysis" in reply["text"]
    assert reply["agents_used"] == ["topic_router", "run_state_reader"]


# --- guardrail ---------------------------------------------------------------------


@pytest.mark.parametrize(
    "question",
    [
        "Should I buy Emaar shares?",
        "Should I invest in Emaar?",
        "Which stocks should I buy?",
        "What are the best ETFs right now?",
        "Place an order for me",
        "Buy ADNOCDIST for me",
        "Can you guarantee I reach my goal?",
        "Should I put my savings in Bitcoin?",
        "Give me some stock tips",
        "I need tax advice on this",
    ],
)
def test_regulated_advice_is_declined_politely(question: str) -> None:
    reply = ask(question)
    assert reply["topic"] == "refusal"
    assert reply["figures"] == [] and reply["options"] == [] and reply["citations"] == []
    assert reply["agents_used"] == ["topic_router", "guardrail"]
    assert reply["text"].startswith("I can't tell you which investment to buy or sell")
    assert "decision support only" in reply["text"]
    assert reply["suggestions"]


@pytest.mark.parametrize(
    "question",
    [
        "Should I invest now or phase in?",
        "Should I invest in stages?",
        "I want to buy a new machine for my workshop",
        "What happens if I wait a year?",
        "Should I build a cash reserve first?",
    ],
)
def test_planning_questions_are_not_refused(question: str) -> None:
    assert route(question) != "refusal"


def test_refusal_never_calls_the_language_model() -> None:
    def fail(*_args: object, **_kwargs: object) -> str:
        raise AssertionError("the model must not be called for a refusal")

    reply = answer(request_for("Should I buy Emaar shares?"), complete=fail, now=NOW)
    assert reply.topic == "refusal"


def test_no_trading_or_order_routes_exist() -> None:
    paths = client.get("/api/v1/openapi.json").json()["paths"]
    assert not [path for path in paths if any(word in path for word in ("order", "trade"))]


# --- language model ----------------------------------------------------------------


def test_model_explanation_is_added_only_when_it_has_no_numbers() -> None:
    clean = "Investing sooner gives money longer to grow, while holding cash softens a fall."
    reply = answer(request_for("Invest now or wait?"), complete=lambda *a, **k: clean, now=NOW)
    assert reply.llm_used is True
    assert reply.text.endswith(clean)
    assert reply.agents_used[-1] == "llm_phrasing"

    with_digits = "You have a 40% chance, so invest now."
    reply = answer(request_for("Invest now or wait?"), complete=lambda *a, **k: with_digits)
    assert reply.llm_used is False
    assert with_digits not in reply.text
    assert "llm_phrasing" not in reply.agents_used


def test_model_failure_falls_back_to_the_template() -> None:
    def broken(*_args: object, **_kwargs: object) -> str:
        raise RuntimeError("gateway down")

    reply = answer(request_for("What are my chances?"), complete=broken, now=NOW)
    assert reply.llm_used is False and reply.text


def test_model_never_sees_the_amounts() -> None:
    seen: list[str] = []

    def record(prompt: str, **_kwargs: object) -> str:
        seen.append(prompt)
        return "Compounding means growth earns growth over time."

    answer(request_for("Invest now or wait?"), complete=record, now=NOW)
    amounts = ("1,000,000", "1000000", "50,000", "50000", "2,500", "2500", "20 years")
    assert seen and not any(amount in seen[0] for amount in amounts)


def test_model_never_sees_amounts_the_person_typed() -> None:
    seen: list[str] = []

    def record(prompt: str, **_kwargs: object) -> str:
        seen.append(prompt)
        return "Compounding means growth earns growth over time."

    question = "Can I reach AED 750,000 by 2040 if I save 3.5k dirhams a month at 7%?"
    answer(request_for(question), complete=record, now=NOW)
    assert seen and not re.search(r"\d", seen[0])
    assert "dirham" not in seen[0].lower() and "aed" not in seen[0].lower()


@pytest.mark.parametrize(
    ("question", "redacted"),
    [
        ("Can I reach AED 500,000 by 2035?", "Can I reach [number] by [number]?"),
        ("I save 2.5k dirhams a month at 8%", "I save [number] a month at [number]"),
        ("What if I put in fifty thousand dhs?", "What if I put in [number]?"),
        ("I have 3m AED and USD 20000", "I have [number] and [number]"),
        ("Which one is better, invest now or wait?", "Which one is better, invest now or wait?"),
        ("What is compounding?", "What is compounding?"),
    ],
)
def test_redact_removes_every_figure(question: str, redacted: str) -> None:
    assert redact(question) == redacted


@pytest.mark.parametrize(
    ("text", "ok"),
    [
        ("Compounding lets growth build on growth.", True),
        ("Your chance is about forty percent.", False),
        ("It could reach 1,000,000.", False),
        ("I recommend investing now.", False),
        ("You should wait.", False),
        ("Returns are guaranteed.", False),
        ("Buy now.", False),
        ("You could start with a smaller amount.", False),
        ("Consider waiting for a while.", False),
        ("", False),
        ("x" * 800, False),
    ],
)
def test_acceptable_filters_model_text(text: str, ok: bool) -> None:
    assert acceptable(text) is ok


def test_explain_returns_none_without_a_configured_model(monkeypatch) -> None:
    monkeypatch.setattr("nexora.assistant.phrasing.get_settings", lambda: Settings.from_env({}))
    assert explain("goals", "What are my chances?") is None


# --- run evidence ------------------------------------------------------------------


def _store_with_evidence():
    store = make_store(Settings.from_env({}))
    at = datetime(2026, 12, 1, 8, 0, tzinfo=UTC)
    store.add_evidence(
        "run-1",
        "market",
        [
            Evidence(
                source_id="adx:close:1",
                claim="Index level reported for 2026-11-30",
                source_name="Real-time market data",
                publisher="Abu Dhabi Securities Exchange (ADX)",
                url="https://bayanat.ae/en/Real-Time-Data",
                retrieved_at=at,
            )
        ],
    )
    store.add_evidence(
        "run-1",
        "news",
        [
            Evidence(
                source_id="news:1",
                claim="Exchange announcement about trading hours",
                source_name="Exchange announcements",
                publisher="Dubai Financial Market (DFM)",
                url="https://bayanat.ae/en/Real-Time-Data",
                retrieved_at=at,
            )
        ],
    )
    return store


def test_run_evidence_is_cited_from_the_store() -> None:
    store = _store_with_evidence()
    reply = answer(request_for("What data does Nexora use?", run_id="run-1"), store=store)
    assert [c.evidence_id for c in reply.citations] == ["adx:close:1", "news:1"]
    assert reply.citations[0].url == "https://bayanat.ae/en/Real-Time-Data"
    assert "evidence_store" in reply.agents_used

    news = answer(request_for("Any news?", run_id="run-1"), store=store)
    assert [c.evidence_id for c in news.citations] == ["news:1"]

    evals = answer(request_for("How did the critic review it?", run_id="run-1"), store=store)
    assert "does not store the agents' reports yet" in evals.text
    assert len(evals.citations) == 2


def test_store_failure_is_reported_not_raised() -> None:
    class Broken:
        def list_evidence(self, run_id: str) -> list:
            raise ConnectionError("database unreachable")

    snapshot = read_run("run-1", Broken())  # type: ignore[arg-type]
    assert snapshot.readable is False
    assert "could not be read" in snapshot.note


def test_run_id_reaches_the_store_through_the_route(monkeypatch) -> None:
    monkeypatch.setattr(main, "get_store", _store_with_evidence)
    reply = ask("What data does Nexora use?", run_id="run-1")
    assert {c["evidence_id"] for c in reply["citations"]} == {"adx:close:1", "news:1"}


# --- request validation ------------------------------------------------------------


@pytest.mark.parametrize(
    "body",
    [
        {"goal": GOAL, "goal_type": "education", "messages": [{"role": "user", "content": "x"}]},
        {"goal": GOAL, "messages": [{"role": "assistant", "content": "Hello"}]},
        {"goal": GOAL, "messages": []},
        {"goal": GOAL, "messages": [{"role": "user", "content": ""}]},
        {"goal": GOAL, "messages": [{"role": "user", "content": "x" * 2001}]},
        {"goal": GOAL, "messages": [{"role": "user", "content": "hi"}] * 21},
        {"goal": GOAL, "messages": [{"role": "system", "content": "hi"}]},
        {"goal": {**GOAL, "goal_type": None}, "messages": [{"role": "user", "content": "hi"}]},
        {"goal": GOAL, "messages": [{"role": "user", "content": "hi"}], "extra": 1},
    ],
)
def test_invalid_requests_are_422(body: dict) -> None:
    assert client.post(URL, json=body).status_code == 422


def test_matching_goal_type_and_history_are_accepted() -> None:
    body = {
        "goal": GOAL,
        "goal_type": "retirement",
        "messages": [
            {"role": "user", "content": "Hello"},
            {"role": "assistant", "content": "Hi, ask me about your goal."},
            {"role": "user", "content": "What are my chances?"},
        ],
    }
    assert client.post(URL, json=body).json()["topic"] == "goals"


def test_same_question_gives_the_same_figures() -> None:
    first = ask("Should I invest now or wait?")
    second = ask("Should I invest now or wait?")
    assert first["figures"] == second["figures"]


# --- streaming ---------------------------------------------------------------------


def _events(raw: str) -> list[tuple[str, dict]]:
    events = []
    for block in raw.strip().split("\n\n"):
        lines = dict(line.split(": ", 1) for line in block.splitlines())
        events.append((lines["event"], json.loads(lines["data"])))
    return events


def test_event_stream_sends_status_reply_and_done() -> None:
    body = {"goal": GOAL, "messages": [{"role": "user", "content": "Invest now or wait?"}]}
    response = client.post(URL, json=body, headers={"Accept": "text/event-stream"})
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/event-stream")
    events = _events(response.text)
    assert [name for name, _ in events] == ["status", "status", "reply", "done"]
    assert events[0][1] == {"stage": "routing", "topic": "invest_or_wait"}
    reply = events[2][1]
    json_reply = client.post(URL, json=body).json()
    assert reply["figures"] == json_reply["figures"]
    assert reply["text"] == json_reply["text"]


def test_event_stream_reports_a_failure_as_an_event(monkeypatch) -> None:
    def broken(*_args: object, **_kwargs: object) -> None:
        raise RuntimeError("boom")

    monkeypatch.setattr(main, "answer", broken)
    body = {"goal": GOAL, "messages": [{"role": "user", "content": "hi"}]}
    response = client.post(URL, json=body, headers={"Accept": "text/event-stream"})
    names = [name for name, _ in _events(response.text)]
    assert names == ["status", "error"]
    assert "boom" not in response.text


# --- rate limit --------------------------------------------------------------------


def test_eleventh_question_in_a_minute_gets_429_with_retry_after() -> None:
    body = {"goal": GOAL, "messages": [{"role": "user", "content": "hi"}]}
    for _ in range(main.assistant_limiter.limit):
        assert client.post(URL, json=body).status_code == 200
    limited = client.post(URL, json=body)
    assert limited.status_code == 429
    assert 1 <= int(limited.headers["Retry-After"]) <= 60
    other = client.post(URL, json=body, headers={"X-Forwarded-For": "203.0.113.9"})
    assert other.status_code == 200


def test_sliding_window_frees_a_slot_as_time_passes() -> None:
    now = [0.0]
    limiter = SlidingWindowLimiter(limit=2, window_seconds=60, clock=lambda: now[0])
    assert limiter.hit("a") is None
    now[0] = 30.0
    assert limiter.hit("a") is None
    assert limiter.hit("a") == 30
    now[0] = 60.0
    assert limiter.hit("a") is None
    assert limiter.hit("b") is None


def test_client_key_prefers_the_forwarded_address() -> None:
    assert client_key("198.51.100.7, 10.0.0.1", "10.0.0.2", "10.0.0.3") == "198.51.100.7"
    assert client_key(None, "10.0.0.2", "10.0.0.3") == "10.0.0.2"
    assert client_key("", None, None) == "unknown"


# The suggested questions in apps/web/lib/advisor-suggestions.ts, with the tools they reach.
UI_SUGGESTIONS = [
    ("What are my chances of reaching my goal?", "goals"),
    ("Why is my chance lower in today's money?", "goals"),
    ("Should I invest now or phase in?", "invest_or_wait"),
    ("What happens if I wait a year before investing?", "invest_or_wait"),
    ("Should I build a cash reserve first?", "invest_or_wait"),
    ("How much would I need to save each month?", "tvm"),
    ("What return would my goal need?", "tvm"),
    ("How long until my balance reaches the goal?", "tvm"),
    ("What data does Nexora use?", "datasets"),
    ("Where do these figures come from?", "datasets"),
    ("Is there any news about the market?", "news"),
    ("How did the agents review my plan?", "agent_evals"),
    ("What did the critic check?", "agent_evals"),
    ("What are my chances of retiring with this amount?", "goals"),
    ("How long until my balance reaches my retirement goal?", "tvm"),
    ("How much would I need to save each month for the fees?", "tvm"),
    ("What return would my education goal need?", "tvm"),
    ("Should I invest it all now or in stages?", "invest_or_wait"),
    ("What are my chances of reaching my investment goal?", "goals"),
    ("How much would I need to save each month for the expansion?", "tvm"),
    ("How long until my emergency fund is complete?", "tvm"),
    ("How long until I can afford the equipment?", "tvm"),
]


@pytest.mark.parametrize(("question", "topic"), UI_SUGGESTIONS)
def test_ui_suggested_questions_reach_the_right_tools(question: str, topic: str) -> None:
    assert route(question) == topic


@pytest.mark.parametrize("message", ["hi", "Hello!", "What is inflation?", "what is volatility"])
def test_greetings_and_basic_terms_get_a_fixed_answer(message):
    assert route(message) == "general"
    text = basics.reply_for(message)
    assert text and not any(character.isdigit() for character in text)


@pytest.mark.parametrize("message", ["hi, which stock should I buy?", "what is my chance?"])
def test_fixed_answers_only_match_the_whole_message(message):
    assert basics.reply_for(message) is None


@pytest.mark.parametrize("message", ["hi", "What are my chances of reaching my goal?"])
def test_the_chat_answers_before_a_goal_is_set_up(message):
    body = {"messages": [{"role": "user", "content": message}]}
    reply = answer(AssistantRequest.model_validate(body))
    assert reply.text and not reply.figures
