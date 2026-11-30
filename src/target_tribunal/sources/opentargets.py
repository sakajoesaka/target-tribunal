"""Open Targets Platform (GraphQL): target biology, genetics, tractability,
safety liabilities and drugs in development.

API: https://api.platform.opentargets.org/api/v4/graphql
"""

from __future__ import annotations

from typing import Any

from ..models import Case, Evidence
from .http import Http

URL = "https://api.platform.opentargets.org/api/v4/graphql"
WEB = "https://platform.opentargets.org"

SEARCH = """
query($q: String!, $entity: String!) {
  search(queryString: $q, entityNames: [$entity], page: {index: 0, size: 5}) {
    hits { id name entity }
  }
}"""

# Exact target-disease association, even when it is outside the top-N list.
ASSOCIATION = """
query($id: String!, $disease: String!) {
  target(ensemblId: $id) {
    associatedDiseases(Bs: [$disease]) {
      rows { score datatypeScores { id score } disease { id name } }
    }
  }
}"""

TARGET = """
query($id: String!, $n: Int!) {
  target(ensemblId: $id) {
    id approvedSymbol approvedName functionDescriptions isEssential
    proteinIds { id source }
    tractability { label modality value }
    safetyLiabilities { event datasource effects { direction } biosamples { tissueLabel } }
    geneticConstraint { constraintType oe oeLower oeUpper }
    associatedDiseases(page: {index: 0, size: $n}) {
      count
      rows { score datatypeScores { id score } disease { id name } }
    }
    drugAndClinicalCandidates {
      count
      rows { maxClinicalStage drug { id name drugType } diseases { disease { name } } }
    }
  }
}"""

# Screening query for the "neglected targets" mode: one disease, its top N
# associated targets, and for each the three things the screen needs — how
# strong the evidence is, how much attention the target has had, and whether
# anything about it is obviously hard.
#
# `literatureOcurrences.count` is Open Targets' own curated count, resolved to
# an Ensembl ID by their entity-recognition pipeline. That matters: plain text
# search is unusable here, because real gene symbols include SET, REST, MAX,
# CAT and IMPACT. Europe PMC returns 1.86M papers for "SET"; this returns
# 7,420, while still agreeing within ~10% on distinctive symbols like LRRK2.
DISEASE_TARGETS = """
query($id: String!, $n: Int!) {
  disease(efoId: $id) {
    id name
    associatedTargets(page: {index: 0, size: $n}) {
      count
      rows {
        score
        target {
          id approvedSymbol approvedName isEssential
          tractability { label modality value }
          literatureOcurrences { count earliestPubYear }
          drugAndClinicalCandidates { count rows { maxClinicalStage } }
          safetyLiabilities { event }
        }
      }
    }
  }
}"""

MODALITY = {"SM": "small molecule", "AB": "antibody", "PR": "PROTAC", "OC": "other modality"}
STAGE_ORDER = ["APPROVAL", "APPROVED", "PHASE_4", "PHASE_3", "PHASE_2", "PHASE_1", "EARLY_PHASE_1", "PRECLINICAL"]


class OpenTargets:
    def __init__(self, http: Http):
        self.http = http

    def _gql(self, query: str, **variables) -> dict[str, Any]:
        out = self.http.post_json(URL, {"query": query, "variables": variables})
        if out.get("errors"):
            raise RuntimeError(f"Open Targets error: {out['errors'][0].get('message')}")
        return out["data"]

    def resolve_target(self, symbol: str) -> tuple[str, str]:
        """Gene symbol -> (Ensembl ID, approved symbol). Prefers an exact symbol match."""
        hits = self._gql(SEARCH, q=symbol, entity="target")["search"]["hits"]
        if not hits:
            raise SystemExit(f"Open Targets has no target matching {symbol!r}")
        exact = next((h for h in hits if h["name"].upper() == symbol.upper()), hits[0])
        return exact["id"], exact["name"]

    def fetch_target(self, ensembl_id: str, n_diseases: int = 50) -> dict[str, Any]:
        return self._gql(TARGET, id=ensembl_id, n=n_diseases)["target"]

    def pick_disease(self, target: dict[str, Any], disease: str | None) -> tuple[str, dict[str, Any] | None]:
        """Resolve the disease to an ontology ID (so "coronary artery disease" finds "coronary
        artery disorder") and fetch the exact association row. No disease given -> top association."""
        rows = target["associatedDiseases"]["rows"]
        if not disease:
            return (rows[0]["disease"]["name"], rows[0]) if rows else ("unspecified disease", None)
        hits = self._gql(SEARCH, q=disease, entity="disease")["search"]["hits"]
        if not hits:
            return disease, None
        d = hits[0]
        assoc = self._gql(ASSOCIATION, id=target["id"], disease=d["id"])["target"]["associatedDiseases"]["rows"]
        return d["name"], (assoc[0] if assoc else None)


    def resolve_disease(self, name: str) -> tuple[str, str]:
        """Disease name -> (ontology ID, canonical name). Prefers an exact name match."""
        hits = self._gql(SEARCH, q=name, entity="disease")["search"]["hits"]
        if not hits:
            raise SystemExit(f"Open Targets has no disease matching {name!r}")
        exact = next((h for h in hits if h["name"].lower() == name.lower()), hits[0])
        return exact["id"], exact["name"]

    def disease_targets(self, efo_id: str, n: int = 50) -> dict[str, Any]:
        """The disease's top N associated targets, with attention and difficulty fields."""
        return self._gql(DISEASE_TARGETS, id=efo_id, n=n)["disease"]


def uniprot_accession(target: dict[str, Any]) -> str | None:
    return next((p["id"] for p in target.get("proteinIds") or [] if p["source"] == "uniprot_swissprot"), None)


def drug_names(target: dict[str, Any], n: int = 8) -> list[str]:
    """Names of drugs acting on the target, most advanced first (salt forms collapsed)."""
    rows = sorted((target.get("drugAndClinicalCandidates") or {}).get("rows", []),
                  key=lambda r: _stage_rank(r["maxClinicalStage"]))
    names = [(r.get("drug") or {}).get("name") for r in rows]
    base = [nm.split()[0] for nm in names if nm]  # "INCLISIRAN SODIUM" -> "INCLISIRAN"
    return list(dict.fromkeys(base))[:n]


def to_evidence(target: dict[str, Any], case: Case, assoc: dict[str, Any] | None) -> list[Evidence]:
    ev: list[Evidence] = []
    url = f"{WEB}/target/{target['id']}"
    sym = target["approvedSymbol"]

    def add(prefix: str, category: str, statement: str, data: dict | None = None, link: str | None = None):
        n = sum(e.id.startswith(prefix + "-") for e in ev) + 1
        ev.append(Evidence(id=f"{prefix}-{n}", category=category, source="Open Targets",
                           statement=statement, url=link or url, data=data or {}))

    # --- biology
    for desc in (target.get("functionDescriptions") or [])[:1]:
        add("BIO", "biology", f"Function of {sym} (UniProt via Open Targets): {_trim(desc, 900)}")
    if target.get("isEssential") is not None:
        add("BIO", "biology",
            f"{sym} is {'' if target['isEssential'] else 'NOT '}flagged as a core essential gene in CRISPR screens (DepMap).",
            {"isEssential": target["isEssential"]})

    # --- genetics: association with the case disease
    if assoc:
        by_type = {d["id"]: round(d["score"], 3) for d in assoc.get("datatypeScores") or []}
        parts = ", ".join(f"{k}={v}" for k, v in sorted(by_type.items(), key=lambda kv: -kv[1]))
        add("GEN", "genetics",
            f"Open Targets association score between {sym} and {assoc['disease']['name']} is "
            f"{assoc['score']:.3f} (0-1 scale). Evidence types: {parts or 'n/a'}. "
            f"genetic_association reflects human genetic evidence; literature reflects text-mining only.",
            {"score": assoc["score"], "datatypeScores": by_type},
            f"{WEB}/evidence/{target['id']}/{assoc['disease']['id']}")
    else:
        add("GEN", "genetics",
            f"Open Targets has NO association between {sym} and {case.disease!r} "
            f"({sym} is associated with {target['associatedDiseases']['count']} other diseases). "
            "There is no systematic genetic, clinical or literature evidence linking them.")

    top = target["associatedDiseases"]["rows"][:8]
    if top:
        add("GEN", "genetics",
            f"Top diseases associated with {sym}: " + "; ".join(f"{r['disease']['name']} ({r['score']:.2f})" for r in top) + ".",
            {"top": [(r["disease"]["name"], r["score"]) for r in top]})

    lof = next((c for c in target.get("geneticConstraint") or [] if c["constraintType"] == "lof"), None)
    if lof and lof.get("oeUpper") is not None:
        tolerant = lof["oeUpper"] >= 0.6
        add("GEN", "genetics",
            f"gnomAD loss-of-function constraint for {sym}: observed/expected = {lof['oe']:.2f} "
            f"(upper bound {lof['oeUpper']:.2f}). "
            + ("Humans appear to tolerate losing a copy of this gene, which is reassuring for inhibiting it."
               if tolerant else
               "Loss-of-function variants are depleted in humans, suggesting the gene is dosage-sensitive (a safety flag for inhibition)."),
            {"oe": lof["oe"], "oeUpper": lof["oeUpper"]})

    # --- chemistry / druggability
    tract = [t for t in target.get("tractability") or [] if t["value"]]
    if tract:
        by_mod: dict[str, list[str]] = {}
        for t in tract:
            by_mod.setdefault(MODALITY.get(t["modality"], t["modality"]), []).append(t["label"])
        add("TRACT", "chemistry",
            "Tractability flags that are TRUE: " + "; ".join(f"{m}: {', '.join(ls)}" for m, ls in by_mod.items()) + ".",
            {"tractability": by_mod})
    else:
        add("TRACT", "chemistry", f"No positive tractability flags for {sym} in any modality.")

    # --- clinical: drugs against this target
    drugs = target.get("drugAndClinicalCandidates") or {"count": 0, "rows": []}
    rows = sorted(drugs["rows"], key=lambda r: _stage_rank(r["maxClinicalStage"]))
    for r in rows[:8]:
        diseases = sorted({d["disease"]["name"] for d in r["diseases"] if d.get("disease")})
        drug = r.get("drug") or {}
        add("DRUG", "clinical",
            f"{drug.get('name', 'Unnamed drug')} ({drug.get('drugType', 'unknown type')}) targets {sym}; "
            f"furthest clinical stage: {r['maxClinicalStage']}. Indications studied: {', '.join(diseases[:8]) or 'n/a'}.",
            {"drug": drug, "stage": r["maxClinicalStage"], "diseases": diseases},
            f"https://www.ebi.ac.uk/chembl/compound_report_card/{drug['id']}/" if drug.get("id") else None)
    if not rows:
        add("DRUG", "clinical", f"Open Targets lists no drugs or clinical candidates acting on {sym}.")

    # --- safety
    for s in (target.get("safetyLiabilities") or [])[:8]:
        tissues = sorted({b["tissueLabel"] for b in s.get("biosamples") or [] if b.get("tissueLabel")})
        dirs = sorted({e["direction"] for e in s.get("effects") or [] if e.get("direction")})
        add("SAFE", "safety",
            f"Known safety liability for {sym}: {s.get('event') or 'unspecified event'}"
            + (f" (effect of: {', '.join(dirs)})" if dirs else "")
            + (f"; tissues: {', '.join(tissues[:5])}" if tissues else "")
            + f". Source: {s.get('datasource')}.",
            {"event": s.get("event"), "tissues": tissues, "directions": dirs})
    if not target.get("safetyLiabilities"):
        add("SAFE", "safety", f"No curated target safety liabilities recorded for {sym} in Open Targets "
                              "(absence of evidence, not evidence of safety).")
    return ev


def _stage_rank(stage: str) -> int:
    return STAGE_ORDER.index(stage) if stage in STAGE_ORDER else len(STAGE_ORDER)


def _trim(s: str, n: int) -> str:
    s = s.split(" {ECO:")[0]  # drop UniProt evidence-code tails
    return s if len(s) <= n else s[: n - 1].rsplit(" ", 1)[0] + "…"
