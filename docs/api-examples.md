# Nexora AI API examples

A sample request and response for every `/api/v1` route, so the frontend can be built against them before the backend is finished. The routes are listed in [Nexora_AI_Tech_Stack.md](Nexora_AI_Tech_Stack.md), section 7, and the field names come from section 6.

The frontend always calls the relative path (`/api/v1/...`), so every Vercel preview talks to its own backend. Money is in AED and rates are decimals (`0.08`, not `8`).

Each route's example is added here in the same pull request that adds the route.

| Route | Example |
|---|---|
| `GET /api/v1/health` | [Below](#get-apiv1health) |
| `POST /api/v1/plan/preview` | Not added yet |
| `POST /api/v1/runs` | Not added yet |
| `GET /api/v1/runs/{run_id}` | Not added yet |
| `POST /api/v1/runs/{run_id}/decision` | Not added yet |
| `GET /api/v1/runs/{run_id}/report` | Not added yet |
| `GET /api/v1/runs/{run_id}/evidence` | Not added yet |

The interactive API docs, generated from the code, are at `/api/v1/docs`.

## GET /api/v1/health

Checks that the API is up. Returns `ok` and the app version.

Request:

```http
GET /api/v1/health
```

Response `200 OK`:

```json
{
  "status": "ok",
  "version": "0.1.0"
}
```
