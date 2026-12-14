"""Topic router and guardrail for the advisor chat. Part A: Advait.

Deterministic keyword rules, so the same question always reaches the same tools and the
guardrail cannot be talked out of a refusal. The guardrail runs first: a request for a
security pick, a trade, guaranteed returns or personal tax or legal advice is declined
before any tool runs.
"""

from __future__ import annotations

import re

from nexora.assistant import basics
from nexora.schemas import AssistantTopic

# Regulated advice and execution. Each pattern is matched on the lower-cased question.
REFUSAL_PATTERNS: tuple[re.Pattern[str], ...] = tuple(
    re.compile(pattern)
    for pattern in (
        r"\bshould i (buy|sell|short|hold)\b",
        r"\b(buy|sell|short)\b.{0,40}\b(shares?|stocks?|units|crypto|bitcoin|etf|fund|bonds?)\b",
        r"\b(which|what) (stocks?|shares?|companies|company|etfs?|funds?|crypto)\b.{0,30}"
        r"\b(buy|pick|choose|invest in|should)\b",
        r"\b(best|top|hot) (stocks?|shares?|etfs?|funds?|crypto|picks?)\b",
        r"\b(stock|share) (tips?|picks?)\b",
        r"\b(place|execute|submit|make) (an? |the |my )?(order|trade)s?\b",
        r"\b(trade|invest|buy|sell) (it |this |them )?for me\b",
        r"\bguarantee(d|s)?\b",
        r"\b(risk[- ]free|sure thing|can'?t lose)\b",
        r"\binsider\b",
        r"\b(tax|legal) advice\b",
        r"\bhow (much|many) (tax|zakat)\b",
        r"\b(invest\w*|put \w+ (money|savings)|buy\w*)\b.{0,20}"
        r"\b(bitcoin|ethereum|crypto\w*|nfts?|stocks?|shares?|etfs?|bonds?|funds?)\b",
    )
)

# A named company, fund or ticker after invest/buy/sell, matched on the original text:
# "Should I invest in Emaar?", "buy ADNOCDIST". Capitalised words only, so "invest in
# stages" and "invest now" pass.
NAMED_TARGET = re.compile(
    r"\b(?:[Ii]nvest(?:ing)?|[Pp]ut (?:my |our |the )?(?:money|savings)|[Bb]uy(?:ing)?|"
    r"[Ss]ell(?:ing)?)\s+(?:(?:in|into)\s+)?(?:some |more )?([A-Z][A-Za-z0-9&.-]+)"
)
NAMED_TARGET_ALLOWED = frozenset({"Nexora"})

# Topic rules, checked in this order; the first topic with a match wins.
TOPIC_PATTERNS: tuple[tuple[AssistantTopic, re.Pattern[str]], ...] = tuple(
    (topic, re.compile(pattern))
    for topic, pattern in (
        (
            "invest_or_wait",
            r"\b(invest now|wait|waiting|phase|phased|phasing|lump[- ]sum|all at once|"
            r"dollar[- ]cost|timing|emergency fund first|reserve|cash buffer|drip feed|"
            r"in stages|spread (it|my|the))\b",
        ),
        ("news", r"\b(news|headlines?|sentiment|announcements?)\b"),
        (
            "datasets",
            r"\b(data ?sets?|data|bayanat|adx|dfm|sca|world bank|ministry|sources?|"
            r"evidence|where do)\b",
        ),
        (
            "agent_evals",
            r"\b(agents?|critic|evaluat\w*|review(ed|s)?|checks?|quality gate|"
            r"risk report|portfolio report)\b",
        ),
        (
            "tvm",
            r"\b(how much|monthly|per month|a month|save|saving|savings|time value|tvm|"
            r"compound\w*|interest|returns?|earn|how long|when will|"
            r"when do|inflation|future value|real value)\b",
        ),
        (
            "goals",
            r"\b(goal|on track|chance|chances|probability|likely|likelihood|reach|plan|"
            r"horizon|outcome)\b",
        ),
    )
)

# Which TVM figure a TVM question asks for.
TVM_SAVING = re.compile(r"\b(how much|monthly|per month|a month|save|saving)\b")
TVM_RETURN = re.compile(r"\b(return|rate)\b.{0,20}\b(need|required|have to)\b|\bwhat return\b")
TVM_WHEN = re.compile(r"\b(how long|when will|when do|when would|how many years)\b")


def is_regulated_advice(question: str) -> bool:
    """True if the question asks for a security pick, a trade, a guarantee or personal
    tax or legal advice."""
    text = question.lower()
    if any(pattern.search(text) for pattern in REFUSAL_PATTERNS):
        return True
    return any(
        match.group(1) not in NAMED_TARGET_ALLOWED for match in NAMED_TARGET.finditer(question)
    )


def route(question: str) -> AssistantTopic:
    """The topic of a question. Regulated-advice requests return 'refusal'."""
    if is_regulated_advice(question):
        return "refusal"
    if basics.reply_for(question):
        return "general"
    text = question.lower()
    for topic, pattern in TOPIC_PATTERNS:
        if pattern.search(text):
            return topic
    return "general"


def tvm_focus(question: str) -> str:
    """'saving', 'return', 'when' or 'all': which TVM figure a TVM question asks for."""
    text = question.lower()
    if TVM_RETURN.search(text):
        return "return"
    if TVM_WHEN.search(text):
        return "when"
    if TVM_SAVING.search(text):
        return "saving"
    return "all"
