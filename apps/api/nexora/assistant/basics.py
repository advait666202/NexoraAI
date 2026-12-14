"""Fixed answers for greetings and basic terms in the advisor chat. Part A: Advait.

Deterministic, so these work with no model key. No answer contains a number or advice.
"""

from __future__ import annotations

import re

GREETING = (
    "Hello! I'm Nexora's planning assistant. I can show your chances of reaching your goal, "
    "what you would need to save each month, how investing now compares with waiting, and "
    "what data the figures come from. I can also explain terms such as volatility or inflation."
)
THANKS = "You're welcome. Ask me anything else about your goal."
FAREWELL = "Goodbye. Your plan is here whenever you want to look at it again."

_SMALL_TALK: tuple[tuple[re.Pattern[str], str], ...] = (
    (
        re.compile(
            r"(hi+|hey+|hello+|hiya|salam|as-?salam[ou]? ?alaikum|good (morning|afternoon|"
            r"evening)|how are you( doing)?|who are you|what can you do|help( me)?)"
            r"( there| nexora)?"
        ),
        GREETING,
    ),
    (re.compile(r"(thanks|thank you|thx|great|ok(ay)?|cool|nice)( (so|very) much)?"), THANKS),
    (re.compile(r"(bye|goodbye|see you)"), FAREWELL),
)

_TERMS: tuple[tuple[str, str], ...] = (
    (
        r"volatility",
        "Volatility is how much a value moves up and down over time. Higher volatility "
        "means a wider range of possible results, both better and worse.",
    ),
    (
        r"inflation",
        "Inflation is the general rise in prices over time. It means the same money buys "
        "less later, so a goal set in today's money costs more in the future.",
    ),
    (
        r"diversification",
        "Diversification means spreading money across different things, so that a fall in "
        "one has a smaller effect on the whole.",
    ),
    (
        r"compound(ing| interest)",
        "Compounding means that returns earn returns of their own, so money can grow "
        "faster the longer it stays invested. Losses compound too.",
    ),
    (
        r"monte[- ]carlo( simulation)?",
        "A Monte Carlo simulation tries many possible market paths and counts how many of "
        "them reach the goal. It shows a range of outcomes, not a forecast.",
    ),
    (
        r"(value at risk|var)",
        "Value at risk is an estimate of the loss that would be exceeded only in a bad case, "
        "over a set period and at a set confidence level. Larger losses are still possible.",
    ),
    (
        r"(max(imum)? )?drawdown",
        "A drawdown is the fall from a high point to a later low point. The largest one in "
        "the price history shows how bad a past fall has been.",
    ),
    (
        r"emergency fund",
        "An emergency fund is money kept easy to reach for surprises such as a job loss or "
        "a large bill, so that long-term savings do not have to be touched.",
    ),
    (
        r"(portfolio|asset allocation)",
        "A portfolio is the set of things your money is held in. Asset allocation is how it "
        "is split between them, such as shares and cash.",
    ),
    (
        r"(dfm( general)? index|dfmgi)",
        "The DFM General Index tracks the share prices of companies listed on the Dubai "
        "Financial Market. Nexora uses its daily closing values to measure risk.",
    ),
)

_ASK = r"(what is|what are|what's|whats|what does|define|explain|meaning of|tell me about)"
_DEFINITIONS: tuple[tuple[re.Pattern[str], str], ...] = tuple(
    (re.compile(rf"{_ASK} (a |an |the )?({term})( mean| means)?"), text) for term, text in _TERMS
)


def reply_for(question: str) -> str | None:
    """The fixed answer when the whole message is a greeting or asks what a term means."""
    text = " ".join(question.lower().split()).strip(" .!?,")
    for pattern, answer in (*_SMALL_TALK, *_DEFINITIONS):
        if pattern.fullmatch(text):
            return answer
    return None
