# Nexora AI API examples

A sample request and response for every `/api/v1` route, so the frontend can be built against them before the backend is finished. The routes are listed in [Nexora_AI_Tech_Stack.md](Nexora_AI_Tech_Stack.md), section 7, and the field names come from section 6.

The frontend always calls the relative path (`/api/v1/...`), so every Vercel preview talks to its own backend. Money is in AED and rates are decimals (`0.08`, not `8`).

Each route's example is added here in the same pull request that adds the route.

| Route | Example |
|---|---|
| `GET /api/v1/health` | [Below](#get-apiv1health) |
| `POST /api/v1/plan/preview` | [Below](#post-apiv1planpreview) |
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

## POST /api/v1/plan/preview

Instant engine figures for a goal, for the Setup preview and the Dashboard. The body is a `Goal` (section 6). The figures come from `nexora.engine`: `future_value`, `real_value` and `required_monthly_saving` (TVM, monthly compounding) and `simulate` (10,000 lognormal paths, seed 42). No agents, no LLM and no market data, so the same goal always gives the same figures.

- The body needs `goal_type`, one of `retirement`, `education`, `investments`, `business_expansion`, `emergency_fund` or `equipment_purchase`. It frames the wording on screen and the agents' context; the figures do not depend on it. A missing or unknown type is a `422` on `goal_type`.
- `goal` is the request's goal echoed back unchanged. A screen compares it with the inputs it shows, so it can tell whether the figures belong to them.
- `assumptions` are the planning assumptions the engine used, as decimals. They are the platform defaults from section 6.1 for every goal for now (8% return, 3% inflation, 15% volatility); they are supplied by Nexora, not by the person.
- Amounts are AED and are not rounded; rounding to the dirham is the screen's job. `required_monthly_saving` is `0` when current savings alone reach the goal.
- `evidence` holds one record per figure, with `source_id` `preview:<field>` (for example `preview:future_value`). The engine computed them, so `url` is `null`; `retrieved_at` is `computed_at`.

Request (the base case from section 6.1):

```http
POST /api/v1/plan/preview
Content-Type: application/json

{
  "goal_type": "retirement",
  "target_amount": 1000000,
  "years": 20,
  "current_savings": 50000,
  "monthly_saving": 2500,
  "risk_comfort": "balanced",
  "exclusions": []
}
```

Response `200 OK` (the last three evidence records are cut here; they follow the same pattern for `required_monthly_saving`, `p_goal_real` and `p_goal_nominal`):

```json
{
  "goal": {
    "goal_type": "retirement",
    "target_amount": 1000000.0,
    "years": 20,
    "current_savings": 50000.0,
    "monthly_saving": 2500.0,
    "risk_comfort": "balanced",
    "exclusions": []
  },
  "assumptions": {
    "annual_rate": 0.08,
    "inflation": 0.03,
    "volatility": 0.15
  },
  "future_value": 1718891.177594122,
  "real_value": 951708.3691186621,
  "required_monthly_saving": 2648.076458408101,
  "p_goal_real": 0.3603,
  "p_goal_nominal": 0.8183,
  "computed_at": "2026-12-13T07:55:54.369751Z",
  "evidence": [
    {
      "source_id": "preview:future_value",
      "claim": "Nominal value after 20 years: AED 1,718,891",
      "source_name": "Nexora engine: time value of money",
      "publisher": "Nexora AI",
      "resource_id": null,
      "url": null,
      "retrieved_at": "2026-12-13T07:55:54.369751Z",
      "data_date": null
    },
    {
      "source_id": "preview:real_value",
      "claim": "Value after 20 years in today's money: AED 951,708",
      "source_name": "Nexora engine: time value of money",
      "publisher": "Nexora AI",
      "resource_id": null,
      "url": null,
      "retrieved_at": "2026-12-13T07:55:54.369751Z",
      "data_date": null
    }
  ]
}
```

A different goal gets its own figures. For example `target_amount` 500,000 over 15 years with 1,500 a month returns that goal in `goal` and figures computed for it; nothing is reused from the base case.

Response `422 Unprocessable Content` for invalid input, in FastAPI's standard shape. `loc` ends with the field name, which the screen maps back to the form field:

```json
{
  "detail": [
    {
      "type": "greater_than",
      "loc": ["body", "target_amount"],
      "msg": "Input should be greater than 0",
      "input": 0,
      "ctx": { "gt": 0.0 }
    }
  ]
}
```
