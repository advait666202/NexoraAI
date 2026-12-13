"""Tests for nexora.engine.timing: invest now, phase in, wait, reserve first."""

from __future__ import annotations

import pytest

from nexora.engine.monte_carlo import simulate
from nexora.engine.timing import TIMING_KEYS, simulate_timing
from nexora.engine.tvm import future_value, real_value

BASE = dict(
    pv=50_000.0,
    monthly=2_500.0,
    annual_rate=0.08,
    inflation=0.03,
    years=20,
    volatility=0.15,
    goal=1_000_000.0,
)


def test_invest_now_reproduces_simulate_exactly() -> None:
    timing = simulate_timing(**BASE)
    baseline = simulate(**BASE)
    assert timing["invest_now"].p_goal_real == baseline.p_goal_real
    assert timing["invest_now"].median_real == baseline.median_real
    assert timing["invest_now"].p10_real == baseline.percentiles_by_year[-1].p10


def test_returns_every_option_in_order_and_is_deterministic() -> None:
    first = simulate_timing(**BASE)
    second = simulate_timing(**BASE)
    assert tuple(first) == TIMING_KEYS
    assert first == second


def test_different_seed_changes_the_result() -> None:
    assert simulate_timing(**BASE) != simulate_timing(**BASE, seed=7)


def test_zero_volatility_matches_closed_form_values() -> None:
    inputs = {**BASE, "volatility": 0.0}
    result = simulate_timing(**inputs, window_months=12)
    now = real_value(future_value(50_000, 2_500, 0.08, 20), 0.03, 20)
    assert result["invest_now"].median_real == pytest.approx(now, rel=1e-12)

    # Reserve first: the first year's savings (AED 30,000) stay in cash at 0% for 20 years.
    market_part = future_value(50_000, 2_500, 0.08, 20) - _grown_first_year_savings()
    reserve = real_value(market_part + 30_000, 0.03, 20)
    assert result["reserve_first"].median_real == pytest.approx(reserve, rel=1e-9)

    # Without risk, money that sits in cash at 0% can only end lower.
    assert result["phase_in"].median_real < now
    assert result["wait"].median_real < result["phase_in"].median_real
    assert result["reserve_first"].median_real < now


def _grown_first_year_savings() -> float:
    """What the first 12 monthly savings grow to by year 20 at 8%, compounded monthly."""
    rate = 0.08 / 12
    return sum(2_500 * (1 + rate) ** (240 - month) for month in range(1, 13))


def test_options_are_close_on_the_same_paths() -> None:
    result = simulate_timing(**BASE)
    for key in TIMING_KEYS:
        option = result[key]
        assert 0.0 <= option.p_goal_real <= 1.0
        assert option.p10_real <= option.median_real
        assert abs(option.p_goal_real - result["invest_now"].p_goal_real) < 0.1
        assert option.window_months == 12


def test_window_is_capped_at_the_horizon() -> None:
    result = simulate_timing(**{**BASE, "years": 1}, window_months=36)
    assert {option.window_months for option in result.values()} == {12}


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("pv", -1.0),
        ("monthly", float("nan")),
        ("years", 0),
        ("years", 51),
        ("volatility", -0.1),
        ("goal", 0.0),
        ("window_months", 0),
        ("paths", 0),
        ("seed", -1),
    ],
)
def test_rejects_invalid_inputs(field: str, value: float) -> None:
    with pytest.raises(ValueError):
        simulate_timing(**{**BASE, field: value})


def test_window_end_downside_shows_the_trade_off() -> None:
    result = simulate_timing(**BASE)
    # Waiting keeps everything in cash for the window, so its total then is certain:
    # AED 50,000 plus 12 savings of AED 2,500.
    assert result["wait"].p10_at_window_end == pytest.approx(80_000.0)
    assert result["invest_now"].p10_at_window_end < result["phase_in"].p10_at_window_end
    assert result["phase_in"].p10_at_window_end < result["wait"].p10_at_window_end
