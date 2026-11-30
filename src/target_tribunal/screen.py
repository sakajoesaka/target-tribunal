"""The neglect screen: name a disease, rank its targets by how overlooked they are.

No LLM is involved. Like the evidence ledger, every number here is computed
from a public database so the ranking is reproducible and arguable.

WHY A SCREEN EXISTS AT ALL
A tribunal costs ~13 LLM calls and 15-60s, so it cannot be run over a genome.
This narrows one disease's targets down to a handful worth a hearing.

WHAT "NEGLECTED" MEANS HERE
Not "undrugged" (that usually means there is no binding pocket) and not
"untested" (that is most of the genome). Neglect is *strong evidence with
little attention*: a target the data likes and nobody has written about.

The screen deliberately does NOT decide whether a target is worth pursuing.
It separates three groups and hands the interesting one to the court:

  pursued   - something is already in development against it
  hard      - overlooked, but with a visible reason (essential gene, known
              safety liability, or no tractable handle)
  overlooked - strong evidence, little attention, no obvious reason why

Only "hard" and "overlooked" are worth a trial, and the distinction between
them is exactly what the Bull and Bear should argue about: the Bear's job is
to show the neglect was earned.
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field
from typing import Any, Literal

from .cache import DiskCache
from .config import Settings
from .sources.http import Http
from .sources.opentargets import OpenTargets

Verdictish = Literal["overlooked", "hard", "pursued"]

# Attention is scored on a log scale between these anchors, because literature
# counts span four orders of magnitude. 100 papers or fewer counts as no
# attention at all; 100,000 is a saturated field.
LIT_FLOOR = 100
LIT_CEILING = 100_000

# Below this association score there is no evidence to be neglected, and the
# ranking is just sorting noise. Measured: Parkinson's and Alzheimer's top out
# near 0.9, but visceral leishmaniasis tops out at 0.10 — because its drug
# targets live in the parasite, not in the human genome Open Targets covers.
# Screening a disease like that produces a confident-looking, meaningless list,
# so the screen says so instead.
MIN_EVIDENCE = 0.40

# A complex or a receptor family puts many near-identical subunits in the top
# 20 — complex I alone contributed eight NDUF* rows to Parkinson's. They are
# one biological story, not eight opportunities. `targetClass` cannot separate
# them (it is empty for exactly these targets), so the family is taken from the
# symbol's letter prefix. Crude, but transparent, and it keeps one row per
# family rather than silently dropping anything.
FAMILY_PREFIX = 4
FAMILY_MIN_MEMBERS = 3

# Tractability buckets that mean "there is a way in". Open Targets reports many
# buckets per modality; these are the ones that imply a usable handle rather
# than a mere family resemblance.
HANDLES = {
    "Approved Drug", "Advanced Clinical", "Phase 1 Clinical",
    "Structure with Ligand", "High-Quality Ligand", "High-Quality Pocket",
    "UniProt loc high conf", "GO CC high conf",
}


@dataclass
class ScreenRow:
    symbol: str
    target_id: str
    name: str
    evidence: float            # Open Targets association score, 0-1
    literature: int            # curated papers mentioning this target
    first_year: int | None
    drugs: int                 # drugs and clinical candidates against it
    handles: list[str]         # tractability buckets that give a way in
    essential: bool            # knocking it out kills cells -> toxicity risk
    liabilities: int           # known safety liabilities
    attention: float = 0.0     # 0 = ignored, 1 = saturated
    neglect: float = 0.0       # evidence x (1 - attention), 0-1
    verdict: Verdictish = "overlooked"
    reasons: list[str] = field(default_factory=list)  # why it is hard, if it is
    family: str = ""           # letter-prefix family key, when it has one
    family_others: list[str] = field(default_factory=list)  # subunits folded into this row

    @property
    def headline(self) -> str:
        return (f"{self.symbol}: evidence {self.evidence:.2f}, {self.literature:,} papers, "
                f"{self.drugs} drug{'' if self.drugs == 1 else 's'} -> {self.verdict}")


def _attention(lit: int) -> float:
    """Literature count -> 0-1, on a log scale between the two anchors."""
    if lit <= LIT_FLOOR:
        return 0.0
    span = math.log10(LIT_CEILING) - math.log10(LIT_FLOOR)
    return min(1.0, (math.log10(lit) - math.log10(LIT_FLOOR)) / span)


def _row(raw: dict[str, Any]) -> ScreenRow:
    t = raw["target"]
    lit = t["literatureOcurrences"]["count"]
    handles = sorted({
        b["label"] for b in (t.get("tractability") or [])
        if b.get("value") and b["label"] in HANDLES
    })
    r = ScreenRow(
        symbol=t["approvedSymbol"],
        target_id=t["id"],
        name=t["approvedName"],
        evidence=raw["score"],
        literature=lit,
        first_year=t["literatureOcurrences"].get("earliestPubYear"),
        drugs=(t.get("drugAndClinicalCandidates") or {}).get("count", 0) or 0,
        handles=handles,
        essential=bool(t.get("isEssential")),
        liabilities=len(t.get("safetyLiabilities") or []),
    )
    r.attention = _attention(lit)
    r.neglect = r.evidence * (1.0 - r.attention)

    # Why might this neglect be deserved? Each reason is a fact, not a judgement.
    if r.essential:
        r.reasons.append("essential gene: inhibition is likely to be toxic")
    if r.liabilities:
        r.reasons.append(f"{r.liabilities} known safety liabilit"
                         f"{'y' if r.liabilities == 1 else 'ies'}")
    if not r.handles:
        r.reasons.append("no tractable handle: no ligand, pocket or clinical precedent")

    if r.drugs:
        r.verdict = "pursued"
    elif r.reasons:
        r.verdict = "hard"
    else:
        r.verdict = "overlooked"
    return r


def _family_key(symbol: str) -> str:
    """ "NDUFS5" -> "NDUF", "SLC30A8" -> "SLC3".

    The key keeps digits deliberately. Cutting at the first digit instead would
    turn every solute carrier into one "SLC" family, collapsing the zinc
    transporter SLC30A8 together with unrelated glucose transporters. Four
    characters keeps NDUF* and GRIN* together while holding SLC30 apart
    from SLC2.
    """
    if len(symbol) < FAMILY_PREFIX or not symbol[:3].isalpha():
        return ""
    return symbol[:FAMILY_PREFIX]


def collapse_families(rows: list[ScreenRow]) -> list[ScreenRow]:
    """Keep the most neglected member of each gene family, noting the rest on it."""
    groups: dict[str, list[ScreenRow]] = {}
    for r in rows:
        groups.setdefault(_family_key(r.symbol), []).append(r)
    out: list[ScreenRow] = []
    for key, members in groups.items():
        if not key or len(members) < FAMILY_MIN_MEMBERS:
            out.extend(members)
            continue
        members.sort(key=lambda r: r.neglect, reverse=True)
        head, rest = members[0], members[1:]
        head.family = key
        head.family_others = [m.symbol for m in rest]
        out.append(head)
    out.sort(key=lambda r: r.neglect, reverse=True)
    return out


def screen(disease: str, settings: Settings, top: int = 50, collapse: bool = True,
           log=print) -> tuple[str, str, list[ScreenRow], str | None]:
    """Rank a disease's associated targets by neglect.

    Returns (ontology id, canonical name, rows, warning). The warning is set
    when the disease has too little human target evidence to screen at all.
    """
    http = Http(DiskCache(settings.cache_dir, "http", ttl_hours=settings.http_cache_ttl_hours))
    ot = OpenTargets(http)

    efo_id, name = ot.resolve_disease(disease)
    log(f"• {name} ({efo_id}): fetching top {top} associated targets…")
    data = ot.disease_targets(efo_id, top)
    rows = [_row(r) for r in data["associatedTargets"]["rows"]]
    log(f"  {len(rows)} targets of {data['associatedTargets']['count']:,} associated")

    best = max((r.evidence for r in rows), default=0.0)
    warning = None
    if best < MIN_EVIDENCE:
        warning = (
            f"{name} has no strongly associated human target in Open Targets "
            f"(best score {best:.2f}, below {MIN_EVIDENCE:.2f}). Ranking these by neglect "
            f"would be sorting noise. This usually means the disease is not driven by human "
            f"genetics — for an infectious disease the drug target is in the pathogen."
        )

    rows = [r for r in rows if r.evidence >= MIN_EVIDENCE]
    if collapse:
        before = len(rows)
        rows = collapse_families(rows)
        if before != len(rows):
            log(f"  collapsed {before - len(rows)} gene-family duplicates")
    rows.sort(key=lambda r: r.neglect, reverse=True)
    return efo_id, name, rows, warning


def render(name: str, rows: list[ScreenRow], limit: int = 50) -> str:
    """A plain-text docket, most neglected first."""
    out = [f"\nNEGLECT SCREEN: {name}", "=" * 78,
           f"{'':2}{'symbol':<11}{'neglect':>8}{'evid':>6}{'papers':>9}{'drugs':>6}  {'verdict':<11}why",
           "-" * 78]
    for i, r in enumerate(rows[:limit], 1):
        why = "; ".join(r.reasons) if r.reasons else ("in development" if r.drugs else "—")
        if r.family_others:
            why = f"[+{len(r.family_others)} {r.family}* subunits] {why}"
        out.append(f"{i:>2}{r.symbol:<11}{r.neglect:>8.3f}{r.evidence:>6.2f}"
                   f"{r.literature:>9,}{r.drugs:>6}  {r.verdict:<11}{why[:46]}")
    counts: dict[str, int] = {}
    for r in rows:
        counts[r.verdict] = counts.get(r.verdict, 0) + 1
    out.append("-" * 78)
    out.append("  " + "  ".join(f"{k}: {v}" for k, v in sorted(counts.items())))
    return "\n".join(out)
