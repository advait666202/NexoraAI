# Turning on the language model for Ask Nexora

Ask Nexora (`POST /api/v1/assistant/messages`) works with no model: every answer is built from the engine's figures and templates. With a model, it adds two or three plain-words sentences explaining the idea behind the question, and the reply says `"llm_used": true`.

The model is called through Vercel AI Gateway by [apps/api/nexora/llm.py](../apps/api/nexora/llm.py). It needs two server-side variables: `AI_GATEWAY_API_KEY` (secret) and `LLM_MODEL` (not secret). Neither is ever a `NEXT_PUBLIC_` variable, and neither is ever committed.

## Using a Groq key instead

Set `LLM_API_KEY` (a Groq key starts with `gsk_`) in `apps/api/.env.local` and in Vercel, and redeploy. Nothing else is needed: the address defaults to `https://api.groq.com/openai/v1` and the model to `openai/gpt-oss-20b`; `LLM_BASE_URL` and `LLM_MODEL` override them. `LLM_API_KEY` wins over `AI_GATEWAY_API_KEY`, so leave `LLM_MODEL` empty unless it names a model of that provider.

Checked 14 December 2026 on a free key: the API's own limit headers showed 100 requests a day and 8,000 tokens a minute. Past the limit the chat falls back to its templates. The redacted question is sent to Groq.

## Guardrails (in [apps/api/nexora/assistant/phrasing.py](../apps/api/nexora/assistant/phrasing.py))

- **The model never sees an amount.** It gets the topic, the option names and the question with every figure, number word and currency replaced by `[number]`. The goal's amounts are never sent.
- **The model never writes a number.** Its text is dropped if it has a digit, a percentage, a magnitude or currency word, a recommendation (`you should`, `buy`, `sell` …) or a promise (`guaranteed`, `risk-free` …).
- **Refusals never call the model.** Questions asking which security to buy are answered by a fixed refusal.
- **Any failure falls back to the template.** A timeout, a gateway error or a rejected text means the answer is sent without the model's part.

Tests for all four run without a key (`tests/test_api_assistant.py`).

## Model and spending limit

| | Choice | Why |
|---|---|---|
| Model | `anthropic/claude-haiku-5.5` | $0.10 per million input tokens and $0.50 per million output tokens (AI Gateway price list, 14 December 2026). One answer is about 300 tokens in and at most 220 out: about $0.00014. |
| Cheaper alternative | `google/gemini-2.5-flash-lite` | $0.10 in, $0.40 out per million tokens. |
| Budget on the key | **$5 a month** | About 35,000 answers. When it is used up, the gateway refuses calls and the chat falls back to the templates, so nothing breaks. |

Check current prices on the AI Gateway model list before changing the model.

## Steps

### 1. Create the key with a budget

In the Vercel dashboard: **AI Gateway → API Keys → Create key**. Name it `nexora-ask`, then set a budget of **$5, monthly** on it.

Or with the CLI (needs a recent CLI: `npm i -g vercel@latest`):

```bash
vercel ai-gateway api-keys create --name nexora-ask --amount 5 --refresh-period monthly
```

The key is shown once. Copy it straight into the next step; do not paste it anywhere else.

### 2. Add both variables to Vercel (Production and Preview)

From the repository root, with the project linked (`vercel link`):

```bash
vercel env add AI_GATEWAY_API_KEY production    # paste the key when asked
vercel env add AI_GATEWAY_API_KEY preview
vercel env add LLM_MODEL production             # type: anthropic/claude-haiku-5.5
vercel env add LLM_MODEL preview
```

Or in the dashboard: **Project → Settings → Environment Variables**, add each one and tick Production and Preview. Mark `AI_GATEWAY_API_KEY` as Sensitive.

### 3. Add them locally

Open `apps/api/.env.local` (git ignores it) in your editor and add:

```text
AI_GATEWAY_API_KEY=<paste here>
LLM_MODEL=anthropic/claude-haiku-5.5
```

Restart the API (uvicorn or `vercel dev`): settings are read once at start-up.

### 4. Redeploy

Variables apply to new deployments only. Redeploy production from the dashboard (**Deployments → … → Redeploy**) or with `vercel --prod`; a new push to a PR branch makes a new preview.

### 5. Verify

Send a question that is not a refusal, for example:

```bash
curl -s -X POST https://<deployment>/api/v1/assistant/messages \
  -H "Content-Type: application/json" \
  -d '{"goal":{"goal_type":"retirement","target_amount":1000000,"years":20,"current_savings":50000,"monthly_saving":2500,"risk_comfort":"balanced","exclusions":[]},"messages":[{"role":"user","content":"Should I invest now or wait?"}]}'
```

- With the key: `"llm_used": true`, `"llm_phrasing"` last in `agents_used`, and a last paragraph with no digits. A single `false` can happen when the model's text breaks a rule; ask again or try "What is compounding?".
- Without the key (remove it, redeploy): the same answer without that paragraph, `"llm_used": false`, status 200.

On a protected preview, the request needs a bypass token or a signed-in browser; production needs neither.

## If the key leaks

Revoke it in **AI Gateway → API Keys**, create a new one, and repeat steps 2 to 4.
