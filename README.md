# Nexora AI

A multi-agent investment intelligence prototype. A person enters a savings goal, a set of AI agents gather evidence from Bayanat (the UAE open data portal) and test the plan, and the person approves the result at the end. **Decision support only: nothing ever trades.**

The full plan is in [docs/Nexora_AI_Tech_Stack.md](docs/Nexora_AI_Tech_Stack.md): the stack, the lanes, the shared data formats, the API routes and the base-case numbers. Read it before you start a task.

Presenting? [docs/demo-script.md](docs/demo-script.md) is the five-minute walkthrough of the live site, with what to click, what to say and the honest limits.

## Lanes

Each path has exactly one owner. Edit only your own lane; if you need something from another lane, open an issue titled `[for A]`, `[for B]` or `[for C]`.

| Lane | Who | Paths |
|---|---|---|
| A | Advait | Root files, `.github/`, `docs/`, `apps/api/` except the C paths, Part A of `requirements.txt` |
| B | Zedan | `apps/web/`, all of it |
| C | Alex | `apps/api/nexora/engine/`, `agents/risk.py`, `portfolio.py`, `critic.py`, the C tests, Part C of `requirements.txt` |

`apps/api/nexora/schemas/` is shared by everyone, so a change there needs agreement from all three. Only Advait writes it.

## How changes reach `main`

1. Branch from `main`, named for your lane: `a/...`, `b/...` or `c/...`.
2. Open a pull request into `main` and fill in the checklist. CI runs `ruff` and `pytest` for `apps/api`, and lint and build for `apps/web`; the `CI passed` check must be green.
3. Advait reviews and merges every pull request, his own included. Never push to `main` directly, and never force-push.

No secrets in commits: keys live in Vercel and in your own `.env.local` file, which git ignores. If a key is ever pushed, rotate it straight away.

## Local setup (backend)

You need Python 3.12.

```bash
cd apps/api
python3.12 -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
pytest
ruff check .
```

Environment variables are listed in [.env.example](.env.example). Get the shared development values with `vercel env pull apps/api/.env.local`. Without them the API still runs: with no `DATABASE_URL` it uses an in-memory store, and with no `AI_GATEWAY_API_KEY` the LLM client returns placeholder text. Agent runs are different: they need `USE_STUBS=1` until the agents are built (see [Run everything together](#run-everything-together)).

## Database (Neon Postgres)

[apps/api/nexora/store/](apps/api/nexora/store/) holds the consent store (only the goal inputs, encrypted with `GOAL_ENCRYPTION_KEY`), the evidence store and the audit trail. Code uses `get_store()`, which picks Postgres when `DATABASE_URL` is set and the in-memory store when it is empty.

Create the tables once per database (safe to run again):

```bash
cd apps/api
python -m nexora.store.create_tables
```

The store tests run on the in-memory store, and also on Postgres when `TEST_DATABASE_URL` points at a throwaway database (CI starts one). Never point it at the Neon database: the tests write rows and delete them.

## Run everything together

[vercel.json](vercel.json) defines two Vercel Services: `web` (`apps/web`, Next.js) and `api` (`apps/api`, FastAPI). Requests to `/api/v1/...` go to the API and everything else goes to the web app. You need a recent Vercel CLI (`npm i -g vercel@latest`) and [uv](https://docs.astral.sh/uv/), which Vercel uses to run the Python service.

```bash
cd apps/web && npm install && cd ../..
vercel link        # once, choose the Nexora AI project
vercel dev         # or `vercel dev --local` to run without logging in
```

Open http://localhost:3000. The page should say `API health: ok, version 0.1.0`.

**Agent runs need `USE_STUBS=1` for now.** Most agents are still placeholders, so without it every run stops after profiling with `Research failed. ... agent is not built yet`, and Analysis, Review and Evidence have nothing to show. The LangGraph orchestrator is not at fault. `vercel dev --local` pulls no environment variables, so put the switch in `apps/api/.env.local` (git ignores it; the API reads it when it starts), then restart `vercel dev`:

```bash
echo USE_STUBS=1 >> apps/api/.env.local                          # bash
Add-Content -Encoding ascii apps/api/.env.local "USE_STUBS=1"    # PowerShell
```

With a linked `vercel dev` (no `--local`), a value from the Vercel Development environment wins over the file, so set `USE_STUBS=1` there instead. A run then reaches Review with evidence from every agent (how many records depends on which keys are set). The stand-ins in [apps/api/nexora/agents/stubs.py](apps/api/nexora/agents/stubs.py) are labelled as such. Market Research is the real agent: there is no open ADX or DFM price feed, so its price history is one synthetic series, `SYNTHETIC-SERIES`, and its evidence says so; UAE inflation comes from the World Bank, and Fundamental Research reports the Capital Market Authority's yearly totals (no per-company data exists; [docs/data-sources.md](docs/data-sources.md)). `USE_STUBS` is a local development switch (docs/Nexora_AI_Tech_Stack.md, section 3.5).

**Windows, path with a space:** if `vercel dev` stops with `No dev server available for service "api"`, run it again with `--debug`. If the log says `Found uv at "C:\Users\Your Name\..." but could not run "uv --version"`, Vercel's Python builder is tripping over the space in the path. In PowerShell, put the short (no-space) form of uv's folder first on `PATH` for that session, then start `vercel dev` again:

```powershell
$uvDir = (New-Object -ComObject Scripting.FileSystemObject).GetFolder((Split-Path (Get-Command uv).Source)).ShortPath
$env:PATH = "$uvDir;$env:PATH"
vercel dev
```
