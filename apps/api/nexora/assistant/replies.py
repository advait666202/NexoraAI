"""Builds advisor replies: route the question, call the tools, write the answer. Part A.

Every number in a reply is an engine figure listed in ``figures`` with its evidence; the
sentences around them come from templates here, with numbers formatted from those same
figures. The optional language-model paragraph (phrasing.py) never contains a number.
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import UTC, datetime

from nexora.assistant import basics, phrasing, tools
from nexora.assistant.router import route, tvm_focus
from nexora.engine.timing import TIMING_KEYS
from nexora.plan import planning_assumptions, preview_plan
from nexora.schemas import (
    AssistantCitation,
    AssistantFigure,
    AssistantOption,
    AssistantReply,
    AssistantRequest,
    AssistantTool,
    AssistantTopic,
    Evidence,
    Goal,
    GoalType,
    TimingOptionKey,
)
from nexora.store import Store

GOAL_NOUNS: dict[GoalType, str] = {
    "retirement": "retirement goal",
    "education": "education goal",
    "investments": "investment goal",
    "business_expansion": "business expansion goal",
    "emergency_fund": "emergency fund goal",
    "equipment_purchase": "equipment purchase goal",
}

NOT_ADVICE = "These are scenarios from the engine, not a recommendation."


@dataclass
class Draft:
    """A reply being built: paragraphs, figures and the evidence behind them."""

    topic: AssistantTopic
    paragraphs: list[str] = field(default_factory=list)
    figures: list[AssistantFigure] = field(default_factory=list)
    options: list[AssistantOption] = field(default_factory=list)
    evidence: dict[str, Evidence] = field(default_factory=dict)
    agents: list[AssistantTool] = field(default_factory=lambda: ["topic_router"])
    suggestions: list[str] = field(default_factory=list)

    def use(self, *names: AssistantTool) -> None:
        for name in names:
            if name not in self.agents:
                self.agents.append(name)

    def cite(self, record: Evidence) -> None:
        self.evidence.setdefault(record.source_id, record)

    def figure(
        self,
        label: str,
        value: float,
        unit: str,
        record: Evidence,
        option: TimingOptionKey | None = None,
    ) -> None:
        self.cite(record)
        self.figures.append(
            AssistantFigure(
                label=label,
                value=value,
                unit=unit,
                evidence_id=record.source_id,
                option=option,
            )
        )


def citation(record: Evidence) -> AssistantCitation:
    return AssistantCitation(
        evidence_id=record.source_id,
        source=f"{record.source_name}. Published by {record.publisher}.",
        claim=record.claim,
        date=record.retrieved_at,
        url=record.url,
    )


def _goal_phrase(goal: Goal) -> str:
    years = f"{goal.years} year{'s' if goal.years != 1 else ''}"
    return f"your {GOAL_NOUNS[goal.goal_type]} of {tools.aed(goal.target_amount)} in {years}"


def _evidence_by_id(records: list[Evidence]) -> dict[str, Evidence]:
    return {record.source_id: record for record in records}


# --- topics -------------------------------------------------------------------------


def _goals(draft: Draft, goal: Goal, at: datetime) -> None:
    draft.use("engine_tvm", "engine_monte_carlo")
    preview = preview_plan(goal, now=at)
    records = _evidence_by_id(preview.evidence)
    assumptions = preview.assumptions
    draft.figure(
        "Chance of reaching your goal in today's money",
        preview.p_goal_real,
        "probability",
        records["preview:p_goal_real"],
    )
    draft.figure(
        "Chance of reaching your goal before inflation",
        preview.p_goal_nominal,
        "probability",
        records["preview:p_goal_nominal"],
    )
    draft.figure(
        "Your savings at the horizon, in today's money",
        preview.real_value,
        "AED",
        records["preview:real_value"],
    )
    draft.figure(
        "Monthly saving needed for your goal",
        preview.required_monthly_saving,
        "AED",
        records["preview:required_monthly_saving"],
    )
    draft.cite(tools.assumptions_evidence(assumptions, at))
    draft.paragraphs.append(
        f"For {_goal_phrase(goal)}, {tools.percent(preview.p_goal_real)} of the engine's "
        f"simulated market paths reach the goal in today's money, and "
        f"{tools.percent(preview.p_goal_nominal)} reach it before inflation."
    )
    draft.paragraphs.append(
        f"At an average {tools.percent(assumptions.annual_rate, 2)} a year, saving "
        f"{tools.aed(goal.monthly_saving)} a month on top of {tools.aed(goal.current_savings)} "
        f"grows to {tools.aed(preview.real_value)} in today's money. Reaching the goal at that "
        f"rate takes {tools.aed(preview.required_monthly_saving)} a month."
    )
    draft.paragraphs.append(
        "The chance is lower in today's money because inflation, assumed at "
        f"{tools.percent(assumptions.inflation, 2)} a year, raises the amount the goal will cost."
    )


def _tvm(draft: Draft, goal: Goal, question: str, at: datetime) -> None:
    draft.use("engine_tvm")
    focus = tvm_focus(question)
    preview = preview_plan(goal, now=at)
    records = _evidence_by_id(preview.evidence)
    assumptions = preview.assumptions
    rate = tools.percent(assumptions.annual_rate, 2)

    if focus in ("saving", "all"):
        draft.figure(
            "Monthly saving needed for your goal",
            preview.required_monthly_saving,
            "AED",
            records["preview:required_monthly_saving"],
        )
        draft.paragraphs.append(
            f"To reach {_goal_phrase(goal)} in today's money at {rate} a year, the time value "
            f"of money gives {tools.aed(preview.required_monthly_saving)} a month, on top of "
            f"the {tools.aed(goal.current_savings)} you have now. You entered "
            f"{tools.aed(goal.monthly_saving)} a month."
        )
    if focus in ("return", "all"):
        needed = tools.required_return_for(goal, at)
        if needed.rate is not None and needed.evidence is not None:
            draft.figure(
                "Annual return your goal needs with your savings",
                needed.rate,
                "rate",
                needed.evidence,
            )
            draft.paragraphs.append(
                f"With {tools.aed(goal.monthly_saving)} a month, your savings would need to "
                f"earn {tools.percent(needed.rate, 1)} a year to reach the goal in today's "
                f"money. The planning assumption is {rate}."
            )
        else:
            draft.paragraphs.append(
                "No annual return in the range the engine searches reaches the goal with "
                "these savings, so it cannot give a required return. A different monthly "
                "saving or horizon changes that."
            )
    if focus in ("when", "all"):
        crossing = tools.crossing_for(goal, at)
        if crossing.years is not None:
            draft.figure(
                "Years until your balance first reaches the goal amount, before inflation",
                crossing.years,
                "years",
                crossing.evidence,
            )
            draft.paragraphs.append(
                f"At {rate} a year your balance first reaches {tools.aed(goal.target_amount)} "
                f"after {crossing.years:.1f} years, before inflation. In today's money it "
                "takes longer, because inflation raises what the goal costs."
            )
        else:
            draft.cite(crossing.evidence)
            draft.paragraphs.append(
                f"At {rate} a year your balance does not reach "
                f"{tools.aed(goal.target_amount)} within {tools.MAX_CROSSING_YEARS} years, even "
                "before inflation."
            )
    if focus == "all":
        draft.figure(
            "Your savings at the horizon, before inflation",
            preview.future_value,
            "AED",
            records["preview:future_value"],
        )
        draft.figure(
            "Your savings at the horizon, in today's money",
            preview.real_value,
            "AED",
            records["preview:real_value"],
        )
        draft.paragraphs.insert(
            0,
            f"At {rate} a year, compounded monthly, your plan grows to "
            f"{tools.aed(preview.future_value)} by the horizon, which is "
            f"{tools.aed(preview.real_value)} in today's money.",
        )
    draft.cite(tools.assumptions_evidence(assumptions, at))


def _invest_or_wait(draft: Draft, goal: Goal, at: datetime) -> None:
    draft.use("engine_timing")
    timing = tools.timing_for(goal, at)
    window = timing.options["invest_now"].window_months
    for key in TIMING_KEYS:
        option = timing.options[key]
        record = timing.evidence[key]
        draft.options.append(
            AssistantOption(
                key=key, title=tools.TIMING_TITLES[key], trade_off=tools.TIMING_TRADE_OFFS[key]
            )
        )
        draft.figure(
            "Chance of reaching your goal in today's money",
            option.p_goal_real,
            "probability",
            record,
            option=key,
        )
        draft.figure(
            "Median outcome, in today's money",
            option.median_real,
            "AED",
            record,
            option=key,
        )
        draft.figure(
            f"Low case after {window} months (10th percentile)",
            option.p10_at_window_end,
            "AED",
            record,
            option=key,
        )
    draft.paragraphs.append(
        f"Here is how four ways of starting compare for {_goal_phrase(goal)}. The engine runs "
        f"each one on the same simulated market paths, so the differences come from timing "
        f"alone. Money not yet invested is assumed to earn nothing. {NOT_ADVICE}"
    )
    lines = [
        f"- {tools.TIMING_TITLES[key]}: {tools.percent(timing.options[key].p_goal_real)} "
        f"chance, median {tools.aed(timing.options[key].median_real)}."
        for key in TIMING_KEYS
    ]
    draft.paragraphs.append("\n".join(lines))
    draft.cite(tools.assumptions_evidence(planning_assumptions(goal), at))
    draft.paragraphs.append(
        "Investing sooner gives the money longer to grow; holding cash first lowers how much a "
        f"fall in the first {window} months can cost. Which matters more depends on how soon "
        "you might need the money and how you would feel about an early fall."
    )
    if goal.goal_type == "emergency_fund":
        draft.paragraphs.append(
            "For an emergency fund, being able to reach the money quickly can matter more than "
            "growth. This comparison shows growth only."
        )


def _refusal(draft: Draft) -> None:
    draft.use("guardrail")
    draft.paragraphs.append(
        "I can't tell you which investment to buy or sell, place or time a trade, promise a "
        "return, or give personal tax or legal advice. Those are regulated advice, and Nexora "
        "is decision support only."
    )
    draft.paragraphs.append(
        "I can show what the engine says about your goal: your chances of reaching it, what "
        "you would need to save, and how investing now compares with phasing in or waiting. "
        "For personal advice, speak to an adviser licensed in the UAE."
    )


def _datasets(draft: Draft, run: tools.RunSnapshot) -> None:
    draft.use("dataset_catalogue")
    lines = [
        f"- {entry.name} from {entry.publisher}, for {entry.used_by}: {entry.status}."
        for entry in tools.DATASET_CATALOGUE
    ]
    draft.paragraphs.append(
        "The figures you see today come from the Nexora engine alone: time value of money and "
        "a seeded Monte Carlo simulation, with the planning assumptions listed in the "
        "Assumptions chapter. Return, volatility and inflation come from published yearly UAE "
        "data from the World Bank, not from live market prices."
    )
    draft.paragraphs.append(
        "The agents are planned to read these datasets, most of them through Bayanat "
        f"({tools.BAYANAT_REAL_TIME_DATA_URL}):\n" + "\n".join(lines)
    )
    _run_evidence(draft, run)


def _news(draft: Draft, goal: Goal, run: tools.RunSnapshot) -> None:
    draft.use("news")
    news = tools.read_news(goal)
    draft.paragraphs.append(news.note)
    draft.paragraphs.append(
        "I won't summarise market news from memory, because it could be out of date or wrong."
    )
    _run_evidence(draft, run, agent="news")


def _agent_evals(draft: Draft, run: tools.RunSnapshot) -> None:
    draft.use("run_state_reader")
    if run.run_id is None:
        draft.paragraphs.append(
            "There is no full analysis for this goal yet, so there are no agent reports to "
            "review. When a run finishes, the profiling, research, risk, portfolio and critic "
            "results will be summarised here with their evidence."
        )
        return
    draft.paragraphs.append(
        "The API does not store the agents' reports yet (profile, research, risk, portfolio "
        "and critic), so I can't summarise their evaluations. I can show the evidence the run "
        "has saved."
    )
    _run_evidence(draft, run)


def _run_evidence(draft: Draft, run: tools.RunSnapshot, agent: str | None = None) -> None:
    if run.run_id is None:
        return
    draft.use("evidence_store")
    if not run.readable:
        draft.paragraphs.append(run.note)
        return
    records = [r for r in run.evidence if agent is None or r.agent == agent]
    if not records:
        draft.paragraphs.append("This run has no saved evidence for that yet.")
        return
    counts = tools.evidence_by_agent(records)
    summary = ", ".join(f"{name} {count}" for name, count in counts.items())
    draft.paragraphs.append(
        f"This run's evidence store holds these records, by agent: {summary}. Each one is "
        "cited below with its source and date."
    )
    for record in records:
        draft.cite(record)


# Topics whose answer is computed from the person's goal.
GOAL_TOPICS = frozenset({"goals", "tvm", "invest_or_wait", "news"})
NEED_GOAL = (
    "To work that out I need your goal. Set it up (amount, years, savings and risk comfort) "
    "and ask me again. Until then I can explain terms and general ideas."
)


def _general(draft: Draft) -> None:
    draft.paragraphs.append(
        "I can explain the figures for your goal, work out what you would need to save or "
        "earn, compare investing now with phasing in, waiting or keeping a cash reserve first, "
        "and describe the data Nexora uses. Every number comes from the Nexora engine, with "
        "its evidence. I can't pick investments or place trades."
    )


# --- suggestions --------------------------------------------------------------------

TOPIC_SUGGESTIONS: dict[AssistantTopic, tuple[str, ...]] = {
    "goals": (
        "How much would I need to save each month?",
        "Should I invest now or phase in?",
        "What data are these figures based on?",
    ),
    "tvm": (
        "What are my chances of reaching my goal?",
        "What return would my goal need?",
        "Should I invest now or wait?",
    ),
    "invest_or_wait": (
        "What are my chances of reaching my goal?",
        "How much would I need to save each month?",
        "What data does Nexora use?",
    ),
    "datasets": (
        "Is there any news about the market?",
        "What are my chances of reaching my goal?",
        "How did the agents review my plan?",
    ),
    "news": (
        "What data does Nexora use?",
        "Should I invest now or phase in?",
        "What are my chances of reaching my goal?",
    ),
    "agent_evals": (
        "What data does Nexora use?",
        "What are my chances of reaching my goal?",
        "Should I invest now or wait?",
    ),
    "refusal": (
        "What are my chances of reaching my goal?",
        "Should I invest now or phase in?",
        "How much would I need to save each month?",
    ),
    "general": (
        "What are my chances of reaching my goal?",
        "Should I invest now or phase in?",
        "What data does Nexora use?",
    ),
}

GOAL_TYPE_SUGGESTIONS: dict[GoalType, str] = {
    "retirement": "How long until my balance reaches the goal?",
    "education": "What return would my goal need?",
    "investments": "Should I invest now or phase in?",
    "business_expansion": "How much would I need to save each month?",
    "emergency_fund": "Should I build a cash reserve first?",
    "equipment_purchase": "How long until my balance reaches the goal?",
}


def _intent(question: str) -> tuple[AssistantTopic, str]:
    topic = route(question)
    return topic, tvm_focus(question) if topic == "tvm" else ""


def _suggestions(topic: AssistantTopic, goal_type: GoalType | None, question: str) -> list[str]:
    """Up to three follow-ups, led by one for the goal type, skipping what was just asked."""
    asked = _intent(question)
    picks = [*TOPIC_SUGGESTIONS[topic]]
    if goal_type:
        picks.insert(0, GOAL_TYPE_SUGGESTIONS[goal_type])
    unique: list[str] = []
    for item in picks:
        if item not in unique and _intent(item) != asked:
            unique.append(item)
    return unique[:3]


# --- entry point --------------------------------------------------------------------


def answer(
    request: AssistantRequest,
    *,
    store: Store | None = None,
    now: datetime | None = None,
    complete: Callable[..., str] | None = None,
) -> AssistantReply:
    """Answer the last user message of ``request`` for its goal.

    Args:
        request: The validated request.
        store: Evidence store for the run. Only read, and only when ``run_id`` is given.
        now: Computation time, for tests. Defaults to the current UTC time.
        complete: Language-model call, for tests. Defaults to nexora.llm.complete when
            AI_GATEWAY_API_KEY is set; with no key no model is called.
    """
    at = now or datetime.now(UTC)
    goal = request.goal
    question = request.messages[-1].content
    topic = route(question)
    draft = Draft(topic=topic)

    run = tools.read_run(request.run_id, store if request.run_id else None)
    if topic == "refusal":
        _refusal(draft)
    elif goal is None and topic in GOAL_TOPICS:
        draft.paragraphs.append(NEED_GOAL)
    elif topic == "goals":
        _goals(draft, goal, at)
    elif topic == "tvm":
        _tvm(draft, goal, question, at)
    elif topic == "invest_or_wait":
        _invest_or_wait(draft, goal, at)
    elif topic == "datasets":
        _datasets(draft, run)
    elif topic == "news":
        _news(draft, goal, run)
    elif topic == "agent_evals":
        _agent_evals(draft, run)
    else:
        _general(draft)

    llm_used = False
    fixed = basics.reply_for(question) if topic == "general" else None
    if fixed:
        draft.paragraphs[:] = [fixed]
    elif topic != "refusal":
        titles = [option.title for option in draft.options]
        explanation = phrasing.explain(topic, question, titles, complete=complete)
        if explanation:
            draft.use("llm_phrasing")
            if topic == "general":
                draft.paragraphs.clear()  # Answer the question, not the stock description.
            draft.paragraphs.append(explanation)
            llm_used = True

    return AssistantReply(
        text="\n\n".join(draft.paragraphs),
        topic=topic,
        figures=draft.figures,
        options=draft.options,
        citations=[citation(record) for record in draft.evidence.values()],
        agents_used=draft.agents,
        suggestions=_suggestions(topic, goal.goal_type, question) if goal else [],
        llm_used=llm_used,
        computed_at=at,
    )
