"""Contracts for the advisor chat, POST /api/v1/assistant/messages. Part A.

The assistant answers questions about one goal. Every number in a reply comes from the
engine (TVM, Monte Carlo, timing comparison) and is listed in ``figures`` with the
evidence record it rests on; the language model, when one is configured, only writes a
digit-free explanation around them. The assistant never names a security to buy or sell,
never places an order and declines requests for regulated advice.
"""

from typing import Literal

from pydantic import AwareDatetime, Field, model_validator

from nexora.schemas.common import GoalType, NexoraModel
from nexora.schemas.goal import Goal

MAX_MESSAGES = 20
MAX_MESSAGE_CHARS = 2000

AssistantTopic = Literal[
    "goals",
    "tvm",
    "invest_or_wait",
    "datasets",
    "news",
    "agent_evals",
    "refusal",
    "general",
]
AssistantTool = Literal[
    "topic_router",
    "guardrail",
    "run_state_reader",
    "engine_tvm",
    "engine_monte_carlo",
    "engine_timing",
    "evidence_store",
    "dataset_catalogue",
    "news",
    "llm_phrasing",
]
TimingOptionKey = Literal["invest_now", "phase_in", "wait", "reserve_first"]
FigureUnit = Literal["AED", "probability", "rate", "years"]


class AssistantMessage(NexoraModel):
    """One turn of the conversation, as the screen shows it."""

    role: Literal["user", "assistant"] = Field(description="Who wrote the message.")
    content: str = Field(
        min_length=1,
        max_length=MAX_MESSAGE_CHARS,
        description="The message text.",
    )


class AssistantRequest(NexoraModel):
    """Body of POST /api/v1/assistant/messages."""

    run_id: str | None = Field(
        default=None,
        min_length=1,
        max_length=100,
        description="The run the conversation is about, if a full analysis was started.",
    )
    goal: Goal | None = Field(
        default=None,
        description="The goal on screen, if one is set up. Figures are computed only with a goal.",
    )
    goal_type: GoalType | None = Field(
        default=None,
        description="What the goal is for. Optional; when sent it must equal goal.goal_type.",
    )
    messages: list[AssistantMessage] = Field(
        min_length=1,
        max_length=MAX_MESSAGES,
        description="The conversation so far, oldest first. The last message is the "
        "question to answer and must come from the user.",
    )

    @model_validator(mode="after")
    def _check_consistency(self) -> "AssistantRequest":
        if self.goal is not None and self.goal_type not in (None, self.goal.goal_type):
            raise ValueError("goal_type must equal goal.goal_type")
        if self.messages[-1].role != "user":
            raise ValueError("the last message must come from the user")
        return self


class AssistantCitation(NexoraModel):
    """One evidence record a reply rests on."""

    evidence_id: str = Field(min_length=1, description="The evidence record's source_id.")
    source: str = Field(min_length=1, description="Dataset or source name, with its publisher.")
    claim: str = Field(min_length=1, description="What the record supports, in plain words.")
    date: AwareDatetime = Field(description="When the data was fetched or computed (UTC).")
    url: str | None = Field(
        default=None,
        description="Link to the source. None only for figures the engine computed itself.",
    )


class AssistantFigure(NexoraModel):
    """One number in a reply. Always computed by the engine, never by a language model."""

    label: str = Field(min_length=1, description="What the number is, naming whose goal.")
    value: float = Field(allow_inf_nan=False, description="The number, in ``unit``.")
    unit: FigureUnit = Field(
        description="AED, probability (0 to 1), rate (annual decimal) or years."
    )
    source: Literal["engine"] = Field(default="engine", description="Always 'engine'.")
    evidence_id: str = Field(min_length=1, description="The citation this figure rests on.")
    option: TimingOptionKey | None = Field(
        default=None,
        description="For an invest-or-wait comparison, the option this figure belongs to.",
    )


class AssistantOption(NexoraModel):
    """One option of an invest-or-wait comparison. Its numbers are in ``figures``."""

    key: TimingOptionKey = Field(description="Option id, shared with its figures.")
    title: str = Field(min_length=1, description="Short name, e.g. 'Phase in over 12 months'.")
    trade_off: str = Field(min_length=1, description="What the option gives and costs.")


class AssistantReply(NexoraModel):
    """Response of POST /api/v1/assistant/messages (and the SSE 'reply' event)."""

    text: str = Field(min_length=1, description="The answer, in plain words.")
    topic: AssistantTopic = Field(description="What the question was about.")
    figures: list[AssistantFigure] = Field(
        default_factory=list, description="Every number the answer uses."
    )
    options: list[AssistantOption] = Field(
        default_factory=list, description="Invest-or-wait options, when compared."
    )
    citations: list[AssistantCitation] = Field(
        default_factory=list, description="Evidence for the figures and claims."
    )
    agents_used: list[AssistantTool] = Field(
        default_factory=list, description="Tools and agents that produced the answer, in order."
    )
    suggestions: list[str] = Field(
        default_factory=list, description="Follow-up questions the assistant can answer."
    )
    llm_used: bool = Field(
        description="True if a language model wrote part of ``text``. It never writes numbers."
    )
    computed_at: AwareDatetime = Field(description="When the answer was computed (UTC).")
