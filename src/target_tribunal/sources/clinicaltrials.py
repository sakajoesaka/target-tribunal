"""ClinicalTrials.gov v2: what has been tried in humans, and what failed.

Stopped trials (terminated / withdrawn / suspended) with a `whyStopped`
reason are the most valuable records here; they feed the Bear.

API: https://clinicaltrials.gov/data-api/api
"""

from __future__ import annotations

from typing import Any

from ..models import Evidence
from .http import Http

API = "https://clinicaltrials.gov/api/v2/studies"
FIELDS = "NCTId,BriefTitle,OverallStatus,WhyStopped,Phase,Condition,EnrollmentCount,StartDate,InterventionName"
STOPPED = "TERMINATED|WITHDRAWN|SUSPENDED"


class ClinicalTrials:
    def __init__(self, http: Http):
        self.http = http

    def _search(self, query: dict[str, str], cond: str | None = None, status: str | None = None, n: int = 10) -> dict[str, Any]:
        params = {**query, "pageSize": n, "countTotal": "true", "fields": FIELDS, "sort": "@relevance"}
        if cond:
            params["query.cond"] = cond
        if status:
            params["filter.overallStatus"] = status
        return self.http.get_json(API, params)

    def fetch(self, symbol: str, disease: str, drugs: list[str]) -> dict[str, Any]:
        # Searching by the names of drugs that hit the target is far more precise than
        # free-text searching the gene symbol (which also matches diet studies etc.).
        query = {"query.intr": " OR ".join(drugs)} if drugs else {"query.term": symbol}
        return {
            "searched_by": f"interventions {', '.join(drugs)}" if drugs else f"free text '{symbol}'",
            "all_for_target": self._search(query, n=1)["totalCount"],
            "for_case": self._search(query, cond=disease, n=8),
            "stopped": self._search(query, status=STOPPED, n=8),
        }


def _flatten(study: dict[str, Any]) -> dict[str, Any]:
    p = study["protocolSection"]
    status = p.get("statusModule", {})
    return {
        "nct": p["identificationModule"]["nctId"],
        "title": p["identificationModule"].get("briefTitle", ""),
        "status": status.get("overallStatus"),
        "why_stopped": status.get("whyStopped"),
        "phases": p.get("designModule", {}).get("phases", []),
        "enrollment": p.get("designModule", {}).get("enrollmentInfo", {}).get("count"),
        "conditions": p.get("conditionsModule", {}).get("conditions", []),
        "interventions": [i["name"] for i in p.get("armsInterventionsModule", {}).get("interventions", [])],
        "start": status.get("startDateStruct", {}).get("date"),
    }


def to_evidence(symbol: str, disease: str, raw: dict[str, Any]) -> list[Evidence]:
    case_trials = [_flatten(s) for s in raw["for_case"].get("studies", [])]
    stopped = [_flatten(s) for s in raw["stopped"].get("studies", [])]
    ev = [Evidence(
        id="CT-SUMMARY", category="clinical", source="ClinicalTrials.gov",
        url=f"https://clinicaltrials.gov/search?term={symbol}",
        statement=f"ClinicalTrials.gov (searched by {raw['searched_by']}): {raw['all_for_target']} registered studies; "
                  f"{raw['for_case'].get('totalCount', 0)} of them in '{disease}'; "
                  f"{raw['stopped'].get('totalCount', 0)} were terminated, withdrawn or suspended.",
        data={"all": raw["all_for_target"], "case": raw["for_case"].get("totalCount", 0),
              "stopped": raw["stopped"].get("totalCount", 0)},
    )]
    seen: set[str] = set()
    for t in case_trials + stopped:
        if t["nct"] in seen:
            continue
        seen.add(t["nct"])
        stop = f" Stopped because: \"{t['why_stopped']}\"." if t["why_stopped"] else ""
        ev.append(Evidence(
            id=f"CT-{t['nct']}",
            category="clinical", source="ClinicalTrials.gov",
            url=f"https://clinicaltrials.gov/study/{t['nct']}",
            statement=f"{t['nct']}: \"{t['title']}\". Status {t['status']}; phase {'/'.join(t['phases']) or 'n/a'}; "
                      f"n={t['enrollment'] or '?'}; conditions: {', '.join(t['conditions'][:4])}; "
                      f"interventions: {', '.join(t['interventions'][:3])}.{stop}",
            data=t,
        ))
    return ev
