# Running the frontend on the Python engine, and where API keys go

## Why the Dashboard showed a different goal

In mock mode (`NEXT_PUBLIC_USE_MOCKS=1`) the mock adapter has fixed figures for one example goal only
(1,000,000 AED over 20 years), and the browser is not allowed to calculate figures. Any other goal therefore
came back with the example's figures. With the Python API connected, `POST /api/v1/plan/preview` computes
every goal in `nexora.engine` (TVM and the seeded Monte Carlo), and the Dashboard shows the figures for the
goal you set up, with the formulas the engine used.

## Run both locally

The frontend always calls the relative path `/api/v1`. On Vercel the `api` service answers it. On a laptop,
`next.config.ts` forwards `/api/*` to the address in `NEXORA_API_ORIGIN` (server-side, not `NEXT_PUBLIC_`).

1. Python API (Python 3.12), from `apps/api`:

   ```powershell
   py -3.12 -m venv .venv
   .venv\Scripts\python -m pip install -r requirements.txt uvicorn
   .venv\Scripts\python -m uvicorn main:app --host 127.0.0.1 --port 8000
   ```

   `uvicorn` is only the local server; Vercel runs `main:app` itself. `.venv/` is ignored by git.
   Check it: http://127.0.0.1:8000/api/v1/docs

2. Frontend, from `apps/web`, in a second terminal:

   ```powershell
   $env:NEXT_PUBLIC_USE_MOCKS = "0"; $env:NEXORA_API_ORIGIN = "http://127.0.0.1:8000"; npm run dev
   ```

   Both variables are read when the dev server starts (or at `next build`), so restart after changing them.
   Unset `NEXORA_API_ORIGIN` and set `NEXT_PUBLIC_USE_MOCKS=1` to go back to mock data.

What works live today: `GET /health`, `POST /plan/preview` (Setup review, Dashboard), and
`POST /assistant/messages` (Ask Nexora). Not built in the API yet: `POST /runs` and the run routes, so
Start analysis says the analysis is not available on this server (handoff A2).

## Where API keys go

Every key is server-side, in the Python API. None goes in the frontend, and none is ever a
`NEXT_PUBLIC_` variable (those are copied into the browser bundle).

| Key | What it turns on | Read in |
|---|---|---|
| `AI_GATEWAY_API_KEY`, `LLM_MODEL` | Language model calls (agent summaries, Ask Nexora wording) through Vercel AI Gateway. Empty: placeholder text, no model calls | `apps/api/nexora/config.py`, `nexora/llm.py` |
| `BAYANAT_BASE_URL`, `BAYANAT_API_KEY` | Bayanat data layer: ADX and DFM prices, SCA records, economic series | `nexora/config.py`, `nexora/data/` |
| `HF_API_TOKEN` | FinBERT sentiment for the News and Sentiment agent (Hugging Face Inference API) | `nexora/config.py` |
| `DATABASE_URL`, `GOAL_ENCRYPTION_KEY` | Neon Postgres for runs and checkpoints; AES-256-GCM key for stored goals. Empty: in-memory store | `nexora/config.py`, `nexora/store/` |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Redis cache | `nexora/config.py` |
| News API (later) | Not wired yet: `read_news()` in `nexora/assistant/tools.py` is the stub that returns "unavailable". Advait adds a `NEWS_API_KEY` setting to `config.py` and `.env.example`, and replaces the stub | `nexora/assistant/tools.py` |

How to set them:

- **Locally:** copy the root `.env.example` to `apps/api/.env.local` and fill in values, or run
  `vercel env pull apps/api/.env.local`. Git ignores `.env.local`. Restart uvicorn after a change.
- **On Vercel:** Project, Settings, Environment Variables. Add each key to Production and Preview, then
  redeploy. For the frontend, the only variables are `NEXT_PUBLIC_USE_MOCKS` (0 or 1) and, locally only,
  `NEXORA_API_ORIGIN`.
- Never paste a key into a chat, a commit, an issue or a `NEXT_PUBLIC_` variable. If one leaks, rotate it at
  the provider.
