# Data sources: what each dataset really provides

This file answers section 3A.2 of [Nexora_AI_Tech_Stack.md](Nexora_AI_Tech_Stack.md). Each entry was checked by opening the page and, where one exists, calling its API. Only what was actually checked is written here; the rest is marked **PENDING**.

No paid plan or paid data vendor is used or proposed anywhere in this file.

## Summary

| Dataset | Publisher | Open data? | Used by | Status |
|---|---|---|---|---|
| Real-time market data | ADX | **No.** Bayanat links to the ADX home page only. | Market Research, Risk | Not connected: no free source with price history was found. |
| Real-time market data | DFM | **No.** Bayanat links to DFM's list of licensed (paid) market-data providers. | Market Research, Risk | General Index daily closes from a file downloaded from DFM's website. Not live. |
| UAE data: consumer-price inflation | World Bank | **Yes.** Open API, no key, CC BY 4.0. | Market Research | **Connected** (`nexora/data/worldbank.py`). |
| Licensed companies, revoked licences, legal actions, violations 2020–2025 | Capital Market Authority (CMA, formerly SCA) | **Yes, but yearly totals only.** Reuse allowed, citing CMA. | Fundamental Research, Critic | **Connected** for licensed-company and revoked-licence totals (`nexora/data/cma.py`). No per-company data exists. |
| UAE Market Intelligence | Ministry of Economy | PENDING | Market Research | Not used yet |
| Prices and Indices, Money and Banking, National Accounts | Bayanat Economy category | PENDING (the dataset catalogue returned HTTP 500 when checked) | Market Research | Not used yet |
| News headlines | NewsData.io (fallback source) | Not Bayanat: no news dataset is listed there. Free plan. | News and Sentiment | **Connected** (`nexora/data/newsdata.py`), with FinBERT for the scores |

## How Bayanat works

Checked 14 December 2026.

- **The Real-Time Data page** (https://bayanat.ae/en/Real-Time-Data) is a list of links. Most go to other government sites. It holds no market data itself.
- **The API** `GET https://bayanat.ae/api/DatasetResources/GetDatasetResource` answers HTTP 200 with an empty body when no resource id is given. It is only useful for resources hosted on Bayanat itself, which the market entries are not.
- **Licence:** Bayanat's *Copyright and Data Licensing* page (last updated 14 May 2026) puts datasets on the portal under **CC BY 4.0**. Required attribution: "Data source: Bayanat Portal – UAE Open Data Platform (https://bayanat.ae/en)", with a link to the dataset page where possible. Its *Terms and Conditions* (last updated 1 June 2026) say the data is provided "as is", with no guarantee of accuracy or continuous availability.

## The datasets on the plan

### ADX and DFM real-time market data: not available as open data

- **ADX:** the Bayanat entry "Real Time data on Abu Dhabi Securities Exchange (ADX)" links to https://www.adx.ae/, the exchange's home page. There is no dataset, download or documented open API.
- **DFM:** the Bayanat entry "Real-time DFM market data" links to https://www.dfm.ae/the-exchange/market-information/marketdata-providers. As the address says, this is DFM's list of licensed market-data providers, which are paid vendors. The page is behind a bot check, which was not bypassed.
- **What Nexora does:** the Market Research agent reads DFM General Index daily closes from `apps/api/nexora/data/files/dfmgi_daily_close.csv`, exported by hand from [DFM's historical data page](https://www.dfm.ae/the-exchange/statistics-reports/historical-data/dfmgi) (487 closes, 2 January 2025 to 14 December 2026). To update it, export again, replace the file and redeploy. **[DFM's disclaimer](https://marketwatch.dfm.ae/) requires advance written permission to copy, display or redistribute its data; none has been received.** No price is generated: without the file there is no price series.

### UAE consumer-price inflation: World Bank (connected)

- **Source:** the Bayanat entry "UAE Data – the world bank" links to https://data.worldbank.org/country/AE.
- **API:** `GET https://api.worldbank.org/v2/country/ARE/indicator/FP.CPI.TOTL.ZG?format=json`. No key. JSON: `[metadata, rows]`, one row per year, `value` in percent.
- **Latest value (checked 14 December 2026):** 1.25% for 2025. Dataset last updated 11 November 2026. Annual, so a year's value appears months after the year ends.
- **Licence:** CC BY 4.0 (World Bank Data Catalog, public licences page). Attribution is in each evidence record.
- **How it is used:** `MarketResearch.inflation_rate`, as a decimal, with an evidence record (`market:inflation:ARE:<year>`). If the API fails, the last good value from the past day is served; with none, `inflation_rate` is `None` and a coverage gap says why. Tests use the saved response in `apps/api/tests/fixtures/worldbank/` and never call the API.
- **Not yet used by the engine:** the TVM and Monte Carlo figures still use the planning assumption of 3% inflation (`nexora/plan.py`). See *Decisions needed*.

### SCA company data: now the Capital Market Authority (CMA)

Checked 14 December 2026. Bayanat's Real-Time Data page links six SCA pages under `www.sca.gov.ae/en/open-data/numbers-and-statistics/graphs-and-statistics/`. They are now served by the **Capital Market Authority (CMA)**, which replaced the SCA.

| Page | What it really has | Read by Nexora? |
|---|---|---|
| The number of licensed companies | **Gone**: the page says "Page Not Found". | No |
| Licensed companies by emirate | A spreadsheet (`.xlsx`) of yearly counts per emirate and in total, 2020–2025. Last updated 1 January 2026. | **Yes**: the yearly totals (254 in 2025, 361 in 2024) |
| Licensed companies by classification | A spreadsheet of yearly counts per type of licence (fund management, financial advice …). | No (not needed for the plan) |
| Companies whose licences were revoked | Yearly counts in the page text (5 in 2025, 12 in 2020). The spreadsheet holds only an infographic. | **Yes** |
| Legal actions against licensed companies | An image only; the spreadsheet holds only an infographic. | No: nothing to read |
| Violation classification data 2020–2025 | An image only, as above. | No |

- **No dataset names a company.** None gives a licence status, violations or financial statements for any company. So `FundamentalAnalysis.issuers` is always empty, and a coverage gap says why. Nothing about any company is invented.
- **Terms:** CMA's Open Data Policy: "Open data may be used, reused, and republished by any natural person or corporate or government body", and users "are obliged to cite CMA as the source of the data". Every evidence record says "Source: Capital Market Authority (CMA) open data".
- **How it is read:** `nexora/data/cma.py` downloads the spreadsheet and the revoked-licence page, caches them for a day, and serves the last good copy if the site fails. Tests use the real files saved in `apps/api/tests/fixtures/cma/`.
- **Not used:** CMA's site also lists licensed and registered companies by name ("Licensed Companies", "Registered Companies"). These are financial firms licensed by CMA, not the listed companies a portfolio would hold, and they are not on the plan.

### News: NewsData.io (fallback source) and FinBERT

Checked 14 December 2026. Bayanat lists no news dataset, so this is a fallback source under section 3A.3: used only with `ENABLE_FALLBACK_SOURCES=1`.

- **Free plan:** 200 credits a day (the API's own limit headers), no card. `content` and the AI fields are locked; only the headline, link, source and date are used. NewsData's blog says free-plan news is delayed 12 hours.
- **Terms:** NewsData.io's terms ask for attribution; every evidence record carries it. Whether the free plan allows commercial use was not confirmed: check before any commercial use.
- **Query:** English headlines naming the Abu Dhabi Securities Exchange or the Dubai Financial Market. Matches are by words, so some are only loosely about UAE markets.
- **Scores:** FinBERT (`ProsusAI/finbert`) on Hugging Face Inference Providers, `HF_API_TOKEN`. Hugging Face's pricing page lists a small monthly credit for free accounts, but the live call with our token on 14 December 2026 returned HTTP 402 ("Purchase pre-paid credits"). No credit was bought.
- **Fallback scorer:** VADER (`vaderSentiment`, MIT), a general English word-list scorer that runs inside the app with no key or network. It is used whenever FinBERT cannot be, and each evidence record names the scorer. It is less accurate than FinBERT on financial wording. The schema still describes the fields as FinBERT's label and confidence: with VADER the score is how strongly the wording leans.

## Decisions needed

1. **Inflation in the engine.** The World Bank puts UAE inflation at 1.25% for 2025. The plan assumes 3%. Keep 3% (it matches the interim report's base case and every test), or move the run to the World Bank figure? Moving it changes every headline figure and must be agreed with Alex.
2. **Market prices.** DFM's index comes from a downloaded file, so it is only as new as the last export. ADX prices are not connected: the free ADX MCP plan gives only the latest trading day and is for registered investors. Confirm DFM's terms before relying on the file.

## Planning assumptions (checked 14 December 2026)

| Figure | Series | Licence | Used as |
|---|---|---|---|
| Expected return, volatility | World Bank `CM.MKT.INDX.ZG`, S&P Global Equity Indices, UAE, yearly % change | CC BY 4.0 (World Bank indicator metadata) | Compound average and sample standard deviation of the last 10 published years (2016 to 2025: 4.18%, 16.09%) |
| Inflation | World Bank `FP.CPI.TOTL.ZG`, UAE | CC BY 4.0 | Latest year (2025: 1.25%) |

Limits: yearly, not live; price only (no dividends); USD change (the dirham is pegged); 2008 has no value.

### Daily prices: from the DFM file

The risk section uses the file's 486 daily returns. The GARCH model needs at least 500, so the engine uses constant historical volatility and says so; a longer export turns GARCH on.
