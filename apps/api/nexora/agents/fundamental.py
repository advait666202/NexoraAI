"""Fundamental Research agent: company facts from the capital-market regulator. Part A: Advait.

What exists (checked 14 December 2026, docs/data-sources.md): the Capital Market Authority
(CMA, formerly SCA) publishes yearly market-wide totals only: how many companies it licenses
and how many licences it revoked. No dataset on the plan names a company, gives its licence
status or its financial statements. So ``issuers`` is always empty and a coverage gap says
why; the totals are reported as evidence, citing CMA as its open data policy requires. No
company data or financials are invented, and no language model is used.
"""

from __future__ import annotations

from datetime import date

from nexora.data import cma
from nexora.schemas import Evidence, FundamentalAnalysis, RunState

NO_ISSUERS_GAP = (
    "No company-level facts: the Capital Market Authority (formerly SCA) datasets on Bayanat "
    "give yearly market-wide totals only, with no company names, licence statuses or "
    "financial statements."
)
IMAGES_ONLY_GAP = (
    "CMA's legal-action and violation-classification data is published as images only, "
    "so it is not read."
)


def _evidence(data: cma.YearlyCounts, key: str, claim: str) -> Evidence:
    year = data.latest_year
    return Evidence(
        source_id=f"fundamental:cma:{key}:{year}",
        claim=f"{claim} {cma.CITATION}.",
        source_name=data.dataset,
        publisher=cma.PUBLISHER,
        url=data.page_url,
        retrieved_at=data.retrieved_at,
        data_date=date(year, 12, 31),
    )


def run_fundamental(state: RunState) -> FundamentalAnalysis:
    del state  # The same regulator figures for every goal.
    gaps = [NO_ISSUERS_GAP, IMAGES_ONLY_GAP]
    evidence: list[Evidence] = []

    try:
        licensed = cma.licensed_companies()
    except cma.CmaUnavailableError as exc:
        gaps.append(f"CMA licensed-company totals could not be read ({exc}).")
    else:
        year = licensed.latest_year
        claim = f"CMA licensed {licensed.counts[year]} companies in {year}"
        if year - 1 in licensed.counts:
            claim += f", against {licensed.counts[year - 1]} in {year - 1}"
        evidence.append(_evidence(licensed, "licensed", claim + "."))

    try:
        revoked = cma.revoked_licences()
    except cma.CmaUnavailableError as exc:
        gaps.append(f"CMA revoked-licence totals could not be read ({exc}).")
    else:
        year = revoked.latest_year
        evidence.append(
            _evidence(
                revoked,
                "revoked",
                f"CMA revoked the licences of {revoked.counts[year]} licensed companies in {year}.",
            )
        )

    return FundamentalAnalysis(issuers=[], coverage_gaps=gaps, evidence=evidence)
