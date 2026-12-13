"""Nexora AI API: the FastAPI app that Vercel runs as the "api" service (main:app). Part A: Advait.

Vercel passes the full request path to this service, so every route sits under
/api/v1, and so do the interactive docs (/api/v1/docs). Sample requests and
responses for every route are in docs/api-examples.md.
"""

import json
import logging
from collections.abc import Iterator
from typing import Annotated

from fastapi import APIRouter, FastAPI, HTTPException, Path, Request
from fastapi.responses import Response, StreamingResponse

from nexora import __version__
from nexora.assistant import SlidingWindowLimiter, answer, client_key, route
from nexora.orchestrator import RunConflictError, RunNotFoundError, RunReport, Runs, get_runs
from nexora.plan import preview_plan
from nexora.schemas import (
    AssistantReply,
    AssistantRequest,
    DecisionRequest,
    Goal,
    PlanPreview,
    RunState,
    StartRunResponse,
)
from nexora.store import EvidenceRecord, get_store

API_PREFIX = "/api/v1"

logger = logging.getLogger("nexora.api")

app = FastAPI(
    title="Nexora AI API",
    version=__version__,
    docs_url=f"{API_PREFIX}/docs",
    redoc_url=None,
    openapi_url=f"{API_PREFIX}/openapi.json",
)

router = APIRouter(prefix=API_PREFIX)

# One limiter per process: see nexora/assistant/rate_limit.py for what that means on Vercel.
assistant_limiter = SlidingWindowLimiter()


@router.get("/health")
def health() -> dict[str, str]:
    """Returns ok and the app version."""
    return {"status": "ok", "version": __version__}


@router.post("/plan/preview", response_model=PlanPreview)
def plan_preview(goal: Goal) -> PlanPreview:
    """Instant engine figures for a goal: TVM and a seeded 10,000-path Monte Carlo.

    No agents, no LLM, no market data. The goal is echoed back unchanged, so the screen can
    tell whether the figures it shows belong to the inputs on screen.
    """
    return preview_plan(goal)


def _sse(event: str, data: object) -> str:
    return f"event: {event}\ndata: {json.dumps(data, separators=(',', ':'))}\n\n"


def _stream_answer(body: AssistantRequest) -> Iterator[str]:
    yield _sse("status", {"stage": "routing", "topic": route(body.messages[-1].content)})
    try:
        reply = answer(body, store=get_store() if body.run_id else None)
    except Exception:  # The stream has started, so the error goes out as an event.
        yield _sse("error", {"detail": "The assistant could not answer just now."})
        return
    yield _sse("status", {"stage": "answered", "agents_used": reply.agents_used})
    yield _sse("reply", reply.model_dump(mode="json"))
    yield _sse("done", {})


@router.post(
    "/assistant/messages",
    response_model=AssistantReply,
    responses={
        200: {"content": {"text/event-stream": {}}},
        429: {"description": "Too many questions from this client; see Retry-After."},
    },
)
def assistant_messages(body: AssistantRequest, request: Request) -> Response | AssistantReply:
    """Advisor chat: answers the last user message for the goal, with engine figures only.

    JSON by default. Send ``Accept: text/event-stream`` for Server-Sent Events: 'status',
    then one 'reply' with the same body as the JSON response, then 'done' (or 'error').
    Read-only: it never trades, never names a security to buy and declines requests for
    regulated advice. Rate-limited per client (429 with Retry-After).
    """
    peer = request.client.host if request.client else None
    key = client_key(request.headers.get("x-forwarded-for"), request.headers.get("x-real-ip"), peer)
    retry_after = assistant_limiter.hit(key)
    if retry_after is not None:
        raise HTTPException(
            status_code=429,
            detail="Too many questions in a short time. Try again in a minute.",
            headers={"Retry-After": str(retry_after)},
        )
    if "text/event-stream" in request.headers.get("accept", ""):
        return StreamingResponse(
            _stream_answer(body),
            media_type="text/event-stream",
            headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
        )
    return answer(body, store=get_store() if body.run_id else None)


RunId = Annotated[str, Path(min_length=1, max_length=100, description="Id of the run.")]

NOT_FOUND = "No analysis run has this id. Start a new analysis from Setup."
UNAVAILABLE = "The analysis service is not available right now. Try again in a moment."


def _runs() -> Runs:
    try:
        return get_runs()
    except Exception:  # e.g. a missing GOAL_ENCRYPTION_KEY or an unreachable database
        logger.exception("The run service could not start")
        raise HTTPException(status_code=503, detail=UNAVAILABLE) from None


@router.post(
    "/runs",
    response_model=StartRunResponse,
    status_code=201,
    responses={503: {"description": "The run service is not available."}},
)
def start_run(goal: Goal) -> StartRunResponse:
    """Starts a full agent run for the goal and runs it to the human review.

    It answers when the run is waiting for review (or has failed, with a reason in
    GET /runs/{run_id}). Nothing is invested or traded; a person approves every plan.
    """
    runs = _runs()
    try:
        state = runs.start(goal)
    except Exception:
        logger.exception("A run could not be started")
        raise HTTPException(status_code=503, detail=UNAVAILABLE) from None
    return StartRunResponse(run_id=state.run_id)


@router.get("/runs/{run_id}", response_model=RunState, responses={404: {"description": NOT_FOUND}})
def get_run(run_id: RunId) -> RunState:
    """The run's stage, revision count, approval and every part of RunState filled so far."""
    try:
        return _runs().get(run_id)
    except RunNotFoundError:
        raise HTTPException(status_code=404, detail=NOT_FOUND) from None


@router.post(
    "/runs/{run_id}/decision",
    response_model=RunState,
    responses={404: {"description": NOT_FOUND}, 409: {"description": "Not awaiting approval."}},
)
def post_decision(run_id: RunId, body: DecisionRequest) -> RunState:
    """Records the person's decision and resumes the run: 'approve' finishes the report,
    'changes' ends it with stage 'changes_requested'."""
    runs = _runs()
    try:
        return runs.decide(run_id, body)
    except RunNotFoundError:
        raise HTTPException(status_code=404, detail=NOT_FOUND) from None
    except RunConflictError:
        raise HTTPException(
            status_code=409, detail="This run is not waiting for a decision."
        ) from None


@router.get(
    "/runs/{run_id}/report",
    response_model=RunReport,
    responses={404: {"description": NOT_FOUND}, 409: {"description": "Not approved yet."}},
)
def get_report(run_id: RunId) -> RunReport:
    """The approved plan with every figure's evidence and the disclaimer."""
    runs = _runs()
    try:
        return runs.report(run_id)
    except RunNotFoundError:
        raise HTTPException(status_code=404, detail=NOT_FOUND) from None
    except RunConflictError:
        raise HTTPException(
            status_code=409, detail="The report is ready once the plan has been approved."
        ) from None


@router.get(
    "/runs/{run_id}/evidence",
    response_model=list[EvidenceRecord],
    responses={404: {"description": NOT_FOUND}},
)
def get_evidence(run_id: RunId) -> list[EvidenceRecord]:
    """Every evidence record of the run, in the order first saved."""
    try:
        return _runs().evidence(run_id)
    except RunNotFoundError:
        raise HTTPException(status_code=404, detail=NOT_FOUND) from None


app.include_router(router)
