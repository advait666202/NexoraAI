"""Nexora AI API: the FastAPI app that Vercel runs as the "api" service (main:app). Part A: Advait.

Vercel passes the full request path to this service, so every route sits under
/api/v1, and so do the interactive docs (/api/v1/docs). Sample requests and
responses for every route are in docs/api-examples.md.
"""

from fastapi import APIRouter, FastAPI

from nexora import __version__
from nexora.plan import preview_plan
from nexora.schemas import Goal, PlanPreview

API_PREFIX = "/api/v1"

app = FastAPI(
    title="Nexora AI API",
    version=__version__,
    docs_url=f"{API_PREFIX}/docs",
    redoc_url=None,
    openapi_url=f"{API_PREFIX}/openapi.json",
)

router = APIRouter(prefix=API_PREFIX)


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


app.include_router(router)
