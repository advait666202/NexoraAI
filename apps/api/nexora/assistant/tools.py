"""Tools the advisor chat calls. Part A: Advait (engine calls: Part C).

Each tool reads one thing: the engine, the run's stored evidence, the dataset catalogue or
the news feed. None of them writes, trades or calls a language model. Tools that are not
connected yet say so instead of inventing data.
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime

from nexora.engine.monte_carlo import DEFAULT_PATHS, DEFAULT_SEED
from nexora.engine.timing import DEFAULT_WINDOW_MONTHS, TimingOption, simulate_timing
from nexora.engine.tvm import goal_crossing_year, required_return
from nexora.plan import ENGINE_PUBLISHER, TVM_SOURCE, planning_assumptions
from nexora.schemas import AgentName, Evidence, Goal, PlanAssumptions, TimingOptionKey
from nexora.store import EvidenceRecord, Store

TIMING_SOURCE = (
    f"Nexora engine: timing comparison ({DEFAULT_PATHS:,} paths, seed {DEFAULT_SEED}, "
    "the same paths for every option)"
)
ASSUMPTIONS_SOURCE = "Planning assumptions from World Bank UAE data"
BAYANAT_REAL_TIME_DATA_URL = "https://bayanat.ae/en/Real-Time-Data"
MAX_CROSSING_YEARS = 50


def aed(value: float) -> str:
    return f"AED {value:,.0f}"


def percent(value: float, digits: int = 0) -> str:
    return f"{value:.{digits}%}"


def engine_evidence(source_id: str, claim: str, source_name: str, at: datetime) -> Evidence:
    """An evidence record for a figure the engine computed for this answer."""
    return Evidence(
        source_id=source_id,
        claim=claim,
        source_name=source_name,
        publisher=ENGINE_PUBLISHER,
        url=None,
        retrieved_at=at,
    )


# --- engine ------------------------------------------------------------------------


def assumptions_evidence(assumptions: PlanAssumptions, at: datetime) -> Evidence:
    return engine_evidence(
        "assistant:assumptions",
        f"Planning assumptions: {percent(assumptions.annual_rate, 2)} a year expected return "
        f"and {percent(assumptions.volatility, 2)} annual volatility (UAE share index history), "
        f"{percent(assumptions.inflation, 2)} a year inflation (latest UAE figure). "
        "Past returns do not predict future returns.",
        ASSUMPTIONS_SOURCE,
        at,
    )


@dataclass(frozen=True)
class RequiredReturn:
    rate: float | None
    evidence: Evidence | None
    reason: str | None


def required_return_for(goal: Goal, at: datetime) -> RequiredReturn:
    """The annual return that reaches the goal in today's money with the current savings."""
    inflation = planning_assumptions(goal).inflation
    try:
        rate = required_return(
            goal.target_amount, goal.current_savings, goal.monthly_saving, inflation, goal.years
        )
    except ValueError as error:
        return RequiredReturn(rate=None, evidence=None, reason=str(error))
    evidence = engine_evidence(
        "assistant:tvm:required_return",
        f"Annual return that turns {aed(goal.current_savings)} today plus "
        f"{aed(goal.monthly_saving)} a month into {aed(goal.target_amount)} in today's money "
        f"in {goal.years} years: {percent(rate, 1)}",
        TVM_SOURCE,
        at,
    )
    return RequiredReturn(rate=rate, evidence=evidence, reason=None)


@dataclass(frozen=True)
class Crossing:
    years: float | None
    evidence: Evidence


def crossing_for(goal: Goal, at: datetime, max_years: int = MAX_CROSSING_YEARS) -> Crossing:
    """When the balance first reaches the goal amount before inflation, at the planning rate."""
    rate = planning_assumptions(goal).annual_rate
    years = goal_crossing_year(
        goal.current_savings, goal.monthly_saving, rate, goal.target_amount, max_years
    )
    when = f"{years:.2f} years" if years is not None else f"not within {max_years} years"
    evidence = engine_evidence(
        "assistant:tvm:goal_crossing_year",
        f"First time the balance reaches {aed(goal.target_amount)} before inflation, "
        f"at {percent(rate, 1)} a year: {when}",
        TVM_SOURCE,
        at,
    )
    return Crossing(years=years, evidence=evidence)


@dataclass(frozen=True)
class TimingResult:
    options: dict[TimingOptionKey, TimingOption]
    evidence: dict[TimingOptionKey, Evidence]


def timing_for(goal: Goal, at: datetime) -> TimingResult:
    """Invest now, phase in, wait and reserve first on the same seeded market paths."""
    assumptions = planning_assumptions(goal)
    options = simulate_timing(
        pv=goal.current_savings,
        monthly=goal.monthly_saving,
        annual_rate=assumptions.annual_rate,
        inflation=assumptions.inflation,
        years=goal.years,
        volatility=assumptions.volatility,
        goal=goal.target_amount,
        window_months=DEFAULT_WINDOW_MONTHS,
    )
    evidence = {
        key: engine_evidence(
            f"assistant:timing:{key}",
            f"{TIMING_TITLES[key]}: {percent(option.p_goal_real, 1)} of simulated paths reach "
            f"{aed(goal.target_amount)} in today's money after {goal.years} years; median "
            f"{aed(option.median_real)} in today's money; 10th percentile after "
            f"{option.window_months} months {aed(option.p10_at_window_end)}",
            TIMING_SOURCE,
            at,
        )
        for key, option in options.items()
    }
    return TimingResult(options=options, evidence=evidence)


TIMING_TITLES: dict[TimingOptionKey, str] = {
    "invest_now": "Invest now",
    "phase_in": "Phase in over 12 months",
    "wait": "Wait 12 months, then invest",
    "reserve_first": "Build a cash reserve first",
}

TIMING_TRADE_OFFS: dict[TimingOptionKey, str] = {
    "invest_now": "All of your savings are in the market from day one, so they have the most "
    "time to grow. A fall soon after you start hits the whole amount.",
    "phase_in": "Your current savings move into the market in equal parts over 12 months. "
    "An early fall hits less of your money, but the part still in cash misses any early rise.",
    "wait": "Nothing is invested for 12 months, so a fall in that year does not touch your "
    "savings. The money in cash earns nothing in this comparison and misses that year's growth.",
    "reserve_first": "The first 12 monthly savings stay in cash for the whole horizon as an "
    "emergency reserve you can reach at any time. That reserve does not grow, so the goal "
    "is harder to reach.",
}


# --- run state and evidence store -------------------------------------------------


@dataclass(frozen=True)
class RunSnapshot:
    """What the API can read about a run today."""

    run_id: str | None
    evidence: list[EvidenceRecord]
    readable: bool
    note: str


def read_run(run_id: str | None, store: Store | None) -> RunSnapshot:
    """The run's stored evidence. Agent reports are not stored by the API yet.

    Never raises: a store that cannot be reached is reported in ``note``.
    """
    if run_id is None:
        return RunSnapshot(
            run_id=None,
            evidence=[],
            readable=False,
            note="No full analysis has been started for this goal.",
        )
    if store is None:
        return RunSnapshot(run_id, [], False, "The evidence store is not configured.")
    try:
        records = store.list_evidence(run_id)
    except Exception:  # Any store failure is reported in the note, never raised.
        return RunSnapshot(run_id, [], False, "The evidence store could not be read just now.")
    return RunSnapshot(run_id, records, True, "")


def evidence_by_agent(records: Sequence[EvidenceRecord]) -> dict[AgentName, int]:
    counts: dict[AgentName, int] = {}
    for record in records:
        counts[record.agent] = counts.get(record.agent, 0) + 1
    return counts


# --- datasets and news --------------------------------------------------------------


@dataclass(frozen=True)
class DatasetEntry:
    name: str
    publisher: str
    used_by: str
    status: str


# From docs/Nexora_AI_Tech_Stack.md, section 3A.2, with what docs/data-sources.md found.
DATASET_CATALOGUE: tuple[DatasetEntry, ...] = (
    DatasetEntry(
        "Real-time market data",
        "Abu Dhabi Securities Exchange (ADX), via Bayanat",
        "Market Research, Risk",
        "not available as open data; a labelled synthetic series is used instead",
    ),
    DatasetEntry(
        "Real-time market data",
        "Dubai Financial Market (DFM), via Bayanat",
        "Market Research, Risk",
        "not available as open data; a labelled synthetic series is used instead",
    ),
    DatasetEntry(
        "Licensed companies, revoked licences, legal actions and violations",
        "Capital Market Authority (CMA, formerly SCA), via Bayanat",
        "Fundamental Research, Critic",
        "connected for yearly totals only (licensed companies, revoked licences); "
        "no per-company data is published",
    ),
    DatasetEntry(
        "UAE Market Intelligence",
        "Ministry of Economy",
        "Market Research",
        "not connected yet",
    ),
    DatasetEntry(
        "UAE data: consumer-price inflation",
        "World Bank",
        "Market Research",
        "connected (annual, CC BY 4.0)",
    ),
    DatasetEntry(
        "Prices and Indices, Money and Banking, National Accounts",
        "Bayanat Economy category",
        "Market Research",
        "not connected yet",
    ),
)


@dataclass(frozen=True)
class NewsResult:
    status: str
    note: str


def read_news(goal: Goal) -> NewsResult:
    """The chat fetches no news itself; headlines are read by the News agent in a run."""
    del goal
    return NewsResult(
        status="unavailable",
        note="This chat does not fetch news. The News and Sentiment agent reads headlines "
        "during a full analysis, when a news source is set up; otherwise it reports "
        "'unavailable' rather than guessing.",
    )
