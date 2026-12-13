"""Advisor chat for POST /api/v1/assistant/messages. Part A: Advait.

An orchestrated assistant with read-only tools: the engine (TVM, Monte Carlo and the
timing comparison), the run's evidence store, the dataset catalogue and a news stub. A
deterministic router picks the tools and a guardrail declines regulated-advice requests.
Numbers come only from the engine; a language model, when configured, adds a digit-free
explanation and nothing else. Nothing here places orders or trades.
"""

from nexora.assistant.rate_limit import SlidingWindowLimiter, client_key
from nexora.assistant.replies import answer
from nexora.assistant.router import is_regulated_advice, route

__all__ = ["SlidingWindowLimiter", "answer", "client_key", "is_regulated_advice", "route"]
