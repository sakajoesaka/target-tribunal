"""Data layer: turns a (gene, disease) request into a Case and an evidence ledger.

No LLM is involved here. Everything is deterministic and cached, so the
evidence is reproducible and every ID points at a real database record.

Open Targets is essential (it defines the case). ChEMBL and ClinicalTrials.gov
are optional: if one is down or blocks us, the trial continues and the gap is
entered into evidence so the agents (and the Bear) know it is missing.
"""

from __future__ import annotations

import time

from ..cache import DiskCache
from ..config import Settings
from ..models import Case, Category, Evidence
from . import chembl, clinicaltrials, opentargets
from .http import Http


def _unavailable(eid: str, category: Category, source: str, err: Exception) -> Evidence:
    return Evidence(
        id=eid, category=category, source=source,
        statement=f"{source} could not be reached during this trial ({type(err).__name__}). "
                  "Its evidence is MISSING from this case file; treat this as a gap, not as negative evidence.",
    )


def gather(symbol: str, disease: str | None, settings: Settings, log=print) -> tuple[Case, list[Evidence]]:
    http = Http(DiskCache(settings.cache_dir, "http", ttl_hours=settings.http_cache_ttl_hours))
    ot = opentargets.OpenTargets(http)

    t = time.monotonic()
    log(f"• Open Targets: resolving {symbol}…")
    ensembl_id, approved = ot.resolve_target(symbol)
    target = ot.fetch_target(ensembl_id)
    disease_name, assoc = ot.pick_disease(target, disease)
    case = Case(target_symbol=approved, target_id=ensembl_id, target_name=target["approvedName"], disease=disease_name)
    evidence = opentargets.to_evidence(target, case, assoc)
    log(f"  Open Targets: {len(evidence)} exhibits ({time.monotonic() - t:.1f}s)")

    t = time.monotonic()
    log("• ChEMBL: medicinal chemistry…")
    try:
        cb = chembl.ChEMBL(http)
        acc = opentargets.uniprot_accession(target)
        ct = cb.target_for_accession(acc) if acc else None
        items = chembl.to_evidence(approved, ct, cb.summary(ct["target_chembl_id"]) if ct else None)
        log(f"  ChEMBL: {len(items)} exhibits ({time.monotonic() - t:.1f}s)")
    except Exception as e:  # noqa: BLE001 - optional source; record the gap and carry on
        items = [_unavailable("CHEM-NA", "chemistry", "ChEMBL", e)]
        log(f"  ChEMBL unavailable: {e}")
    evidence += items

    t = time.monotonic()
    log("• ClinicalTrials.gov: human studies…")
    try:
        raw = clinicaltrials.ClinicalTrials(http).fetch(approved, disease_name, opentargets.drug_names(target))
        items = clinicaltrials.to_evidence(approved, disease_name, raw)
        log(f"  ClinicalTrials.gov: {len(items)} exhibits ({time.monotonic() - t:.1f}s)")
    except Exception as e:  # noqa: BLE001
        items = [_unavailable("CT-NA", "clinical", "ClinicalTrials.gov", e)]
        log(f"  ClinicalTrials.gov unavailable: {e}")
    evidence += items

    log(f"  → {len(evidence)} evidence items for case: {case.title}")
    return case, evidence
