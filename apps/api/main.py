"""Nexora AI API: the FastAPI app that Vercel runs as the "api" service (main:app). Part A: Advait.

Vercel passes the full request path to this service, so every route sits under
/api/v1, and so do the interactive docs (/api/v1/docs). Sample requests and
responses for every route are in docs/api-examples.md.
"""

import json
from collections.abc import Iterator

from fastapi import APIRouter, FastAPI, HTTPException, Request
from fastapi.responses import Response, StreamingResponse

from nexora import __version__
from nexora.assistant import SlidingWindowLimiter, answer, client_key, route
from nexora.orchestrator import (
    DecisionRejectedError,
    ReportNotReadyError,
    RunNotFoundError,
    decide,
    get_report,
    get_run,
    list_evidence,
    start_run,
)
from nexora.plan import preview_plan
from nexora.schemas import (
    Approval,
    AssistantReply,
    AssistantRequest,
    Evidence,
    Goal,
    NexoraModel,
    PlanPreview,
    RunState,
)
from nexora.store import get_store

API_PREFIX = "/api/v1"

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


# --- Agent runs (section 7): POST runs the graph until it waits for a person. ------------

NOT_FOUND = {404: {"description": "No run with this id."}}


class RunCreated(NexoraModel):
    """Body of the POST /api/v1/runs response."""

    run_id: str


def _not_found(run_id: str) -> HTTPException:
    return HTTPException(status_code=404, detail=f"No run with id '{run_id}'.")


@router.post("/runs", response_model=RunCreated, status_code=201)
def create_run(goal: Goal) -> RunCreated:
    """Starts a full agent run for a goal and runs it until it waits for human review.

    Returns the run's id. Read its state with GET /runs/{run_id}: 'awaiting_approval' when it
    is ready for a decision, or 'failed' with the reason in 'error'. Nothing is ever traded.
    """
    return RunCreated(run_id=start_run(goal).run_id)


@router.get("/runs/{run_id}", response_model=RunState, responses=NOT_FOUND)
def read_run(run_id: str) -> RunState:
    """The run's stage and every part of RunState filled so far."""
    try:
        return get_run(run_id)
    except RunNotFoundError:
        raise _not_found(run_id) from None


@router.post(
    "/runs/{run_id}/decision",
    response_model=RunState,
    responses={**NOT_FOUND, 409: {"description": "The run cannot take this decision now."}},
)
def decide_run(run_id: str, body: Approval) -> RunState:
    """The person's decision at human review: 'approve' finishes the report; 'changes' runs
    risk, portfolio and the critic again, once. 409 when the run is not awaiting approval,
    its validation did not pass, or the one revision is used. decided_at is set by the server.
    """
    try:
        return decide(run_id, body.decision, body.note)
    except RunNotFoundError:
        raise _not_found(run_id) from None
    except DecisionRejectedError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from None


@router.get(
    "/runs/{run_id}/report",
    responses={**NOT_FOUND, 409: {"description": "The run has not been approved yet."}},
)
def read_report(run_id: str) -> dict:
    """The approved plan with every figure's evidence. 409 until the run is completed."""
    try:
        return get_report(run_id)
    except RunNotFoundError:
        raise _not_found(run_id) from None
    except ReportNotReadyError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from None


@router.get("/runs/{run_id}/evidence", response_model=list[Evidence], responses=NOT_FOUND)
def read_evidence(run_id: str) -> list[Evidence]:
    """Every evidence record of the run, each source once, in the order the agents ran."""
    try:
        return list_evidence(run_id)
    except RunNotFoundError:
        raise _not_found(run_id) from None


app.include_router(router)
