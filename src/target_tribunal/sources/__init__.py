"""Data layer: turns a (gene, disease) request into a Case and an evidence ledger.

No LLM is involved here. Everything is deterministic and cached, so the
evidence is reproducible and every ID points at a real database record.
"""

from __future__ import annotations

from ..cache import DiskCache
from ..config import Settings
from ..models import Case, Evidence
from . import chembl, clinicaltrials, opentargets
from .http import Http


def gather(symbol: str, disease: str | None, settings: Settings, log=print) -> tuple[Case, list[Evidence]]:
    http = Http(DiskCache(settings.cache_dir, "http", ttl_hours=settings.http_cache_ttl_hours))
    ot = opentargets.OpenTargets(http)

    log(f"• Open Targets: resolving {symbol}…")
    ensembl_id, approved = ot.resolve_target(symbol)
    target = ot.fetch_target(ensembl_id)
    disease_name, assoc = ot.pick_disease(target, disease)
    case = Case(target_symbol=approved, target_id=ensembl_id, target_name=target["approvedName"], disease=disease_name)
    evidence = opentargets.to_evidence(target, case, assoc)

    log("• ChEMBL: medicinal chemistry…")
    cb = chembl.ChEMBL(http)
    acc = opentargets.uniprot_accession(target)
    ct = cb.target_for_accession(acc) if acc else None
    evidence += chembl.to_evidence(approved, ct, cb.summary(ct["target_chembl_id"]) if ct else None)

    log("• ClinicalTrials.gov: human studies…")
    raw = clinicaltrials.ClinicalTrials(http).fetch(approved, disease_name, opentargets.drug_names(target))
    evidence += clinicaltrials.to_evidence(approved, disease_name, raw)

    log(f"  → {len(evidence)} evidence items for case: {case.title}")
    return case, evidence
