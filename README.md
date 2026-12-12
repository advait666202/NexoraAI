# Nexora AI

A multi-agent investment intelligence prototype. A person enters a savings goal, a set of AI agents gather evidence from Bayanat (the UAE open data portal) and test the plan, and the person approves the result at the end. **Decision support only: nothing ever trades.**

The full plan is in [docs/Nexora_AI_Tech_Stack.md](docs/Nexora_AI_Tech_Stack.md): the stack, the lanes, the shared data formats, the API routes and the base-case numbers. Read it before you start a task.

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
2. Open a pull request into `main` and fill in the checklist.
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

Environment variables are listed in [.env.example](.env.example). Get the shared development values with `vercel env pull apps/api/.env.local`. Without them the API still runs: with no `DATABASE_URL` it uses an in-memory store, and with no `AI_GATEWAY_API_KEY` the LLM client returns placeholder text.
