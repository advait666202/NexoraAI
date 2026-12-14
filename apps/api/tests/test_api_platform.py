"""Platform tests: settings, the LLM client and the repository skeleton. Part A: Advait."""

from __future__ import annotations

import importlib
from types import SimpleNamespace

import pytest

from nexora import llm
from nexora.config import DEFAULT_BAYANAT_BASE_URL, Settings

# --- config.py ---------------------------------------------------------------


def test_empty_environment_gives_safe_defaults():
    settings = Settings.from_env({})

    assert settings.llm_enabled is False
    assert settings.use_memory_store is True
    assert settings.bayanat_base_url == DEFAULT_BAYANAT_BASE_URL
    assert settings.use_stubs is False
    assert settings.enable_fallback_sources is False


def test_database_url_switches_off_the_memory_store():
    settings = Settings.from_env({"DATABASE_URL": "postgresql://example/db"})

    assert settings.use_memory_store is False


@pytest.mark.parametrize("value, expected", [("1", True), ("0", False), ("", False)])
def test_switches_are_on_only_for_1(value, expected):
    settings = Settings.from_env({"USE_STUBS": value, "ENABLE_FALLBACK_SOURCES": value})

    assert settings.use_stubs is expected
    assert settings.enable_fallback_sources is expected


def test_upstash_names_fall_back_to_vercel_kv_names():
    kv_only = Settings.from_env({"KV_REST_API_URL": "https://kv", "KV_REST_API_TOKEN": "t1"})
    both = Settings.from_env(
        {
            "UPSTASH_REDIS_REST_URL": "https://upstash",
            "UPSTASH_REDIS_REST_TOKEN": "t2",
            "KV_REST_API_URL": "https://kv",
            "KV_REST_API_TOKEN": "t1",
        }
    )

    assert kv_only.upstash_redis_rest_url == "https://kv"
    assert kv_only.upstash_redis_rest_token == "t1"
    assert both.upstash_redis_rest_url == "https://upstash"
    assert both.upstash_redis_rest_token == "t2"


def test_repr_never_shows_secrets():
    settings = Settings.from_env(
        {
            "AI_GATEWAY_API_KEY": "secret-gateway",
            "BAYANAT_API_KEY": "secret-bayanat",
            "HF_API_TOKEN": "secret-hf",
            "DATABASE_URL": "postgresql://user:secret-db@host/db",
            "GOAL_ENCRYPTION_KEY": "secret-goal-key",
            "UPSTASH_REDIS_REST_TOKEN": "secret-redis",
        }
    )

    assert "secret" not in repr(settings)


# --- llm.py --------------------------------------------------------------------


class _FakeCompletions:
    def __init__(self):
        self.calls = []

    def create(self, **kwargs):
        self.calls.append(kwargs)
        message = SimpleNamespace(content="model reply")
        return SimpleNamespace(choices=[SimpleNamespace(message=message)])


def _use(monkeypatch, settings, client=None):
    monkeypatch.setattr(llm, "get_settings", lambda: settings)

    def fake_client(api_key, base_url):
        if client is None:
            raise AssertionError("no model should be called")
        return client

    monkeypatch.setattr(llm, "_client", fake_client)


def test_complete_returns_placeholder_without_a_key(monkeypatch):
    _use(monkeypatch, Settings(llm_model="any/model"))

    assert llm.complete("Summarise this.") == llm.PLACEHOLDER_TEXT


def test_complete_needs_a_model_when_the_key_is_set(monkeypatch):
    _use(monkeypatch, Settings(ai_gateway_api_key="key"))

    with pytest.raises(llm.LLMConfigError):
        llm.complete("Summarise this.")


def test_complete_calls_the_gateway_with_llm_model(monkeypatch):
    completions = _FakeCompletions()
    client = SimpleNamespace(chat=SimpleNamespace(completions=completions))
    _use(monkeypatch, Settings(ai_gateway_api_key="key", llm_model="provider/model"), client)

    reply = llm.complete("Summarise this.", system="Be brief.")

    assert reply == "model reply"
    assert completions.calls == [
        {
            "model": "provider/model",
            "messages": [
                {"role": "system", "content": "Be brief."},
                {"role": "user", "content": "Summarise this."},
            ],
        }
    ]


# --- skeleton ------------------------------------------------------------------

# Every module from the folder tree, with the functions section 6.1 puts in it.
SKELETON = {
    "nexora.schemas": [],
    "nexora.store": [],
    "nexora.orchestrator": [],
    "nexora.agents.stubs": [],
    "nexora.agents.profiling": ["run_profiling"],
    "nexora.agents.market": ["run_market"],
    "nexora.agents.fundamental": ["run_fundamental"],
    "nexora.agents.news": ["run_news"],
    "nexora.agents.risk": ["run_risk"],
    "nexora.agents.portfolio": ["run_portfolio"],
    "nexora.agents.critic": ["run_critic"],
    "nexora.data.quality": ["check_quality"],
    "nexora.engine.tvm": ["future_value", "real_value", "required_monthly_saving"],
    "nexora.engine.monte_carlo": ["simulate"],
}


@pytest.mark.parametrize("module_name", sorted(SKELETON))
def test_skeleton_module_imports_with_its_functions(module_name):
    module = importlib.import_module(module_name)

    for function_name in SKELETON[module_name]:
        assert callable(getattr(module, function_name)), f"{module_name}.{function_name}"


def test_complete_calls_the_provider_directly_with_llm_api_key(monkeypatch):
    completions = _FakeCompletions()
    client = SimpleNamespace(chat=SimpleNamespace(completions=completions))
    _use(monkeypatch, Settings(llm_api_key="gsk_test", ai_gateway_api_key="other"), client)

    assert llm.complete("Explain compounding.", max_tokens=220) == "model reply"
    call = completions.calls[0]
    assert call["model"] == "openai/gpt-oss-20b"
    assert call["reasoning_effort"] == "low"
    assert call["max_tokens"] == 220 + llm.REASONING_HEADROOM
