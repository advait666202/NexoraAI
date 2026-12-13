"""Development stand-ins for agents that are not built yet, used only when USE_STUBS=1. Part A.

One stand-in per agent, with the same name as the real function in
docs/Nexora_AI_Tech_Stack.md, section 6.1, so the whole graph runs before the real agents and
data are ready. They never pass themselves off as real data:

- The market stand-in serves ONE synthetic price series, generated from a fixed seed, and its
  evidence record says in so many words that it is synthetic and not market data.
- Fundamental and news report nothing and say why (coverage gaps, 'unavailable').
- Every figure in the portfolio stand-in comes from nexora.engine (risk metrics already in the
  state, TVM and the seeded Monte Carlo); nothing is invented.
- The critic stand-in passes the plan and records, as an issue, that it is a stand-in.

Profiling is deterministic and needs no data, so its stand-in is the real rule: the risk band
is the person's own risk comfort and the volatility is the planning assumption.
"""

from __future__ import annotations

from datetime import UTC, datetime

import numpy as np

from nexora.engine.monte_carlo import simulate
from nexora.engine.tvm import required_monthly_saving
from nexora.plan import planning_assumptions
from nexora.schemas import (
    DataQualityReport,
    Evidence,
    FundamentalAnalysis,
    InvestorProfile,
    MarketResearch,
    PriceSeries,
    RunState,
    SavingOption,
    SentimentEvidence,
    StrategyCandidates,
    StrategyOption,
    ValidationIssue,
    ValidationReport,
)

STUB_PUBLISHER = "Nexora AI (development stub)"
STUB_SYMBOL = "STUB-SYNTHETIC"
STUB_SERIES_LENGTH = 500
STUB_SEED = 20261213
STUB_NOTE = "Development stub (USE_STUBS=1): no Bayanat data is connected."


def _now() -> datetime:
    return datetime.now(UTC)


def run_profiling(state: RunState) -> InvestorProfile:
    """The person's goal as validated, their risk comfort as the band, the planning volatility."""
    goal = state.goal
    return InvestorProfile(
        goal=goal,
        risk_band=goal.risk_comfort,
        volatility_assumption=planning_assumptions(goal).volatility,
        missing_fields=[],
    )


def synthetic_series() -> PriceSeries:
    """500 synthetic daily returns from a fixed seed. Never market data, and labelled as such."""
    rng = np.random.default_rng(STUB_SEED)
    returns = rng.normal(loc=0.0003, scale=0.0095, size=STUB_SERIES_LENGTH)
    prices = 100.0 * np.cumprod(1.0 + returns)
    return PriceSeries(
        symbol=STUB_SYMBOL,
        last_price=float(prices[-1]),
        data_date=_now().date(),
        daily_returns=[float(r) for r in returns],
    )


def run_market(state: RunState) -> MarketResearch:
    """One labelled synthetic benchmark series, so the risk agent has returns to model."""
    del state
    at = _now()
    series = synthetic_series()
    return MarketResearch(
        assets=[],
        benchmarks=[series],
        inflation_rate=None,
        risk_free_rate=None,
        coverage_gaps=[
            STUB_NOTE,
            f"{STUB_SYMBOL} is a synthetic series made from a fixed seed, not market data.",
            "No inflation or risk-free rate source is connected; "
            "the planning assumptions are used.",
        ],
        evidence=[
            Evidence(
                source_id="stub:market:synthetic-series",
                claim=f"{STUB_SYMBOL}: {STUB_SERIES_LENGTH} synthetic daily returns "
                f"(seed {STUB_SEED}). Not market data.",
                source_name="Development stub: synthetic price series",
                publisher=STUB_PUBLISHER,
                url=None,
                retrieved_at=at,
                data_date=series.data_date,
            )
        ],
    )


def run_fundamental(state: RunState) -> FundamentalAnalysis:
    """No issuer data without Bayanat: an empty result that says so."""
    del state
    return FundamentalAnalysis(issuers=[], coverage_gaps=[STUB_NOTE], evidence=[])


def run_news(state: RunState) -> SentimentEvidence:
    """No news source is connected: 'unavailable', as the tech stack document prescribes."""
    del state
    return SentimentEvidence(status="unavailable", items=[], evidence=[])


def check_quality(state: RunState) -> DataQualityReport:
    """Passes when there is a price series with history, and notes that the data is a stand-in."""
    research = state.market_research
    series = [*research.benchmarks, *research.assets] if research else []
    usable = [s for s in series if len(s.daily_returns) >= 2]
    return DataQualityReport(
        passed=bool(usable),
        stale_series=[],
        missing_values=[] if usable else ["No price series with daily returns."],
        currency_issues=[],
        licence_notes=[f"{STUB_SYMBOL} is synthetic development data, not licensed market data."],
    )


def run_portfolio(state: RunState) -> StrategyCandidates:
    """One option at the planning assumptions and one saving option, every figure from the engine.

    The CVXPY optimiser (Part C) is not built yet, so there is nothing to choose between; the
    fallback note says so.
    """
    goal = state.goal
    assumptions = planning_assumptions(goal)
    risk = state.risk_metrics
    volatility = risk.volatility_used if risk else assumptions.volatility
    planned = simulate(
        goal.current_savings,
        goal.monthly_saving,
        assumptions.annual_rate,
        assumptions.inflation,
        goal.years,
        volatility,
        goal.target_amount,
    )
    current = StrategyOption(
        name="Planning assumptions",
        weights={STUB_SYMBOL: 1.0},
        expected_return=assumptions.annual_rate,
        volatility=volatility,
        p_goal_real=planned.p_goal_real,
        median_real_value=planned.median_real,
    )
    needed = required_monthly_saving(
        goal.target_amount,
        goal.current_savings,
        assumptions.annual_rate,
        assumptions.inflation,
        goal.years,
    )
    saving = simulate(
        goal.current_savings,
        needed,
        assumptions.annual_rate,
        assumptions.inflation,
        goal.years,
        volatility,
        goal.target_amount,
    )
    return StrategyCandidates(
        options=[current],
        saving_options=[
            SavingOption(
                name=f"Save AED {needed:,.0f} a month",
                monthly_saving=needed,
                years=goal.years,
                p_goal_real=saving.p_goal_real,
            )
        ],
        benchmark=current,
        fallback_note="Development stub: the portfolio optimiser is not built yet, so the only "
        "allocation is the planning assumptions on the synthetic series.",
    )


def run_critic(state: RunState) -> ValidationReport:
    """Passes the plan, and records that no real critique was done."""
    del state
    return ValidationReport(
        passed=True,
        issues=[
            ValidationIssue(
                type="other",
                detail="Development stub: the Validation and Critic agent is not built yet, so "
                "claims were not checked against the evidence.",
                agent_to_rerun=None,
            )
        ],
        revision_requested=False,
    )
