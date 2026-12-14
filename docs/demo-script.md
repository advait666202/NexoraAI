# Demo script: Nexora AI in five minutes

For whoever presents the prototype (Advait or Zedan). It follows one goal from setup to the approved report on the live site, with what to click, what to say, and what is true about the data. Read the "Before the demo" checklist the day before, and again an hour before.

**Live site:** https://nexora-ai-rho-ten.vercel.app

## Three things to say plainly

Say each of these at the point the script marks. Don't soften them.

1. **The prices are synthetic.** There is no open ADX or DFM price feed: Bayanat only links to the exchanges and to paid data vendors. So the price history is one generated series, `SYNTHETIC-SERIES` (fixed seed), and it is labelled as synthetic everywhere it appears. The method is real; the market data is not.
2. **News is scored by VADER.** Headlines are real, from NewsData.io's free plan. FinBERT was the plan, but the free Hugging Face service asks for paid credit, so a general-purpose sentiment scorer (VADER) labels them. Each news evidence record names the scorer used.
3. **This is not financial advice.** Nexora is decision support. It never trades, names nothing to buy and promises no return; the person makes the decision.

## Before the demo

- [ ] PR #44 (the critic) is merged and the production deployment shows it. Check this: on the Review step, the critic's findings should start with "Known limit:", not "Development stub". If "Development stub" still shows, the critic isn't live yet.
- [ ] Open the live site and run the whole script once, an hour before. This warms up the server and checks that the news and chat keys still work.
- [ ] `GET /api/v1/health` returns `{"status":"ok"}`: https://nexora-ai-rho-ten.vercel.app/api/v1/health
- [ ] Use a normal browser window and keep the tab open. The goal is kept in the page's memory: **don't refresh** between Setup and the Report, or the goal is gone and you start over.
- [ ] Ask Nexora uses the free Groq plan (about 100 requests a day). Don't spend them on rehearsals the same morning. If the limit is hit, the chat still answers with the engine's figures, only without the model's explanatory sentence.
- [ ] Optional but safer: add the Neon database (see "If something goes wrong"). Without it, runs live in the server's memory.
- [ ] Have the local fallback ready (see the end) in case the venue's network fails.

## The script (5:00)

The goal used throughout is the base case:

| Field | Value |
|---|---|
| What are you planning for? | Retirement |
| Savings goal | AED 1,000,000 |
| Time horizon | 20 years |
| Current savings | AED 50,000 |
| Monthly contribution | AED 2,500 |
| How much rise and fall can you accept? | Balanced |

### 0:00–0:30 · Home

**Show:** the home page.

**Say:** "Nexora helps a person in the UAE test a savings goal. A team of agents gathers evidence, the engine tests the plan, a critic challenges it, and then it stops: the person decides. It never moves money: there is no broker connection anywhere. And every number comes from a tested Python engine, not from a language model."

**Click:** **Set up your goal →**

### 0:30–1:30 · Setup

**Click:** enter the base-case goal, one step at a time, with **Continue →**.

**Say, while typing:** "Only the goal inputs are stored, encrypted. No name, no email."

**Show:** the review step with the instant preview. The engine figures for this goal are:

- about **25%** of simulated paths reach the goal in today's money, and **43%** before inflation;
- AED 2,500 a month grows to about **AED 819,718** in today's money;
- reaching the goal takes about **AED 3,118** a month;
- the assumptions are **4.18%** return and **16.09%** volatility (UAE share index, 2016 to 2025) and **1.25%** inflation (2025).

**Say:** "The return, volatility and inflation are published UAE figures from the World Bank, not numbers we chose. The figures come from time-value-of-money maths and a seeded Monte Carlo simulation with 10,000 paths, so the same goal always gives the same figures. The gap between the two percentages is inflation."

**Click:** **Start analysis**, then **Follow the analysis**.

### 1:30–2:45 · Analysis

**Show:** the agents finishing one after another. Open a step's detail when it is done.

**Say, step by step:**

- **Profiling:** "It turns the answers into a risk band. A short horizon caps the band."
- **Research, three agents in parallel:**
  - Market: "**The prices are synthetic.** No open UAE price feed exists, so this is a generated series, labelled synthetic wherever it appears. UAE inflation is real, from the World Bank."
  - Fundamental: "The Capital Market Authority's open data gives yearly totals: licensed and revoked companies. It names no companies, so Nexora reports none rather than invent any."
  - News: "Real headlines from NewsData.io. **They are scored by VADER**, a general sentiment scorer, because the finance model needs paid credit."
- **Quality gate:** "Checks the data before any analysis runs, and records the licence notes."
- **Risk:** "GARCH(1,1) with Student-t errors on the series, a drawdown and a CVaR, then the simulation."
- **Portfolio:** "With one series there is nothing to optimise between, so it tests three fixed mixes of the series and cash, and says so."
- **Critic:** "It recomputes every figure with the engine, checks that every claim has evidence, that the weights add up and that exclusions are respected. It can send the plan back once. The known limits, like the synthetic prices, come through as notes, not as failures."

### 2:45–3:30 · Evidence

**Click:** **Evidence** in the menu.

**Say:** "Every fact the run used, with its source, its link when it has one, and when it was retrieved: the synthetic series, World Bank inflation, the two CMA figures, each headline, and the engine's own records."

**Show:** open one headline's link and one World Bank link.

### 3:30–4:15 · Review and approval

**Click:** **Review** in the menu.

**Show:** "Waiting for your review" and "Validation passed", and the critic's findings.

**Say:** "Nothing is final until the person approves. They can ask for changes once, which reruns risk, portfolio and the critic."

**Click:** **Approve the plan**, confirm, then **Read the report →**.

**Show:** the report: the plan, the allocation options, the critic's notes and the evidence, with the approval time.

### 4:15–4:45 · Ask Nexora

**Click:** **Ask Nexora** (bottom right).

**Ask:** "Am I on track for my goal?"

**Say:** "The figures in the answer come from the engine, with links to their evidence. The model only adds plain-English explanation, and it never sees the amounts. If its text contains a number or a recommendation, it is thrown away."

**Ask:** "Which stock should I buy?"

**Show:** the reply is marked **Declined: regulated advice**.

**Say:** "**This is decision support, not financial advice.** It won't name a security or promise a return."

### 4:45–5:00 · Close

**Say:** "To sum up: real agents, a tested engine and a critic that checks the maths, with a person deciding at the end. What's missing is licensed UAE market data; when that is available, the synthetic series is replaced and everything else stays the same."

## Questions you may get

| Question | Honest answer |
|---|---|
| Is the market data real? | No. The price series is synthetic because there is no open ADX or DFM feed. Inflation (World Bank), the CMA totals and the news headlines are real. |
| Why VADER and not FinBERT? | FinBERT through Hugging Face's free service asks for paid credit. VADER runs locally for free. The code still uses FinBERT whenever a working token is set. |
| Can the language model change a figure? | No. Figures come only from the engine. Model text is checked and dropped if it holds a digit, an amount, a percentage or a recommendation. |
| What does the critic do if the maths is wrong? | It names the problem. If rerunning risk and portfolio can fix it, it asks for the one revision; otherwise the validation fails and the plan can't be approved. |
| Where do the return and inflation come from? | World Bank data: the UAE share index's compound average and volatility over the last ten published years, and the latest inflation. They are yearly figures, not live prices, without dividends, and past returns do not predict future ones. |
| Why is the chance lower than a plan using 8%? | 8% was a placeholder. UAE shares returned about 4.18% a year in price terms over 2016 to 2025. |
| Is any calculation still on synthetic data? | Yes: the risk chapter's GARCH model, drawdown and CVaR need daily prices, which have no free source that allows display. |
| Is personal data stored? | Only the goal inputs, encrypted. No names or contact details. |
| Is this advice? | No. Decision support only, not regulated financial advice. |

## If something goes wrong

- **"Run unavailable" or "The run could not be read" after starting:** without a database, a run lives in one server's memory, and a new server instance doesn't have it. Go back to Setup, keep the same goal, and click **Start analysis** again. The fix is a database: in the Vercel dashboard, open nexora-ai → Storage, add Neon (free plan), add `GOAL_ENCRYPTION_KEY` (`.env.example` shows how to make one), create the tables with `python -m nexora.store.create_tables` from `apps/api`, and redeploy.
- **News shows as unavailable:** the NewsData.io daily limit (200 credits) may be used up, or the source is down. Say so: "The news source is unavailable for this run, and the plan says it doesn't use news." The critic lists it as a known limit.
- **The chat answers without an explanatory sentence:** the Groq daily limit is reached. The engine figures still show; carry on.
- **A blank or empty dashboard:** the page was refreshed and the goal is gone. Start again from Setup.
- **No network:** run it locally, in PowerShell. The keys stay in `apps/api/.env.local`.
  1. In one terminal, from `apps/api`: `.venv\Scripts\python -m uvicorn main:app --port 8000`
  2. In another, from `apps/web`: `$env:NEXORA_API_ORIGIN = "http://127.0.0.1:8000"; npm run dev`
  3. Open http://localhost:3000.

  News and the chat model need internet. Without it they fall back as described above.
