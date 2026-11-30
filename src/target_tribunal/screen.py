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
from .models import Evidence
from .sources.http import Http
from .sources.opentargets import WEB, OpenTargets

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


# --------------------------------------------------------- into the courtroom --
# A target that arrives from the docket carries a fact the ordinary case file
# does not have: how little has been written about it, and where that put it
# among its disease's other targets. Without it the court rediscovers the
# biology but never addresses the actual question the screen raised — whether
# the neglect was earned. These exhibits are built here, from the same numbers
# the docket displayed, and entered into evidence like any other record.

PILE_TITLE = {
    "overlooked": "Overlooked",
    "hard": "Neglected for a reason",
    "pursued": "Already in development",
}


@dataclass
class ScreenFinding:
    """One docket row, with enough context to put it into evidence."""

    row: ScreenRow
    disease: str
    efo_id: str
    rank: int          # 1-based position in the docket
    kept: int          # rows the docket kept
    considered: int    # associated targets the screen looked at
    busiest: tuple[str, int]  # the most-studied target the docket kept

    # ------------------------------------------------------------- exhibits --
    def evidence(self) -> list[Evidence]:
        r = self.row
        sym = r.symbol
        src = "Target Tribunal neglect screen (Open Targets)"
        target_url = f"{WEB}/target/{r.target_id}"
        ev: list[Evidence] = []

        def add(category: str, statement: str, data: dict, url: str = target_url) -> None:
            ev.append(Evidence(id=f"NEG-{len(ev) + 1}", category=category, source=src,
                               statement=statement, url=url, data=data))

        first = f" (earliest {r.first_year})" if r.first_year else ""
        busy_sym, busy_lit = self.busiest
        add("attention",
            f"Open Targets' curated literature index links {sym} to {r.literature:,} "
            f"publications{first}. Scored on a log scale where {LIT_FLOOR} papers or fewer counts "
            f"as no attention (0.00) and {LIT_CEILING:,} as a saturated field (1.00), that is an "
            f"attention score of {r.attention:.2f}. For scale, the most-studied target on this "
            f"disease's docket is {busy_sym} with {busy_lit:,} publications.",
            {"literature": r.literature, "attention": r.attention, "firstYear": r.first_year,
             "busiest": {"symbol": busy_sym, "literature": busy_lit}})

        add("attention",
            f"{sym} was not nominated by anyone: it was surfaced by a screen of the top "
            f"{self.considered} targets Open Targets associates with {self.disease}, ranked by "
            f"association score x (1 - attention). It placed {self.rank} of {self.kept} "
            f"(association {r.evidence:.2f}, attention {r.attention:.2f}, neglect score "
            f"{r.neglect:.2f}). This ranks how little studied a target is relative to its "
            f"evidence; it is not a measure of how good a target it is.",
            {"rank": self.rank, "of": self.kept, "considered": self.considered,
             "evidence": r.evidence, "neglect": r.neglect},
            f"{WEB}/disease/{self.efo_id}/associations")

        add("attention",
            f"The screen placed {sym} in the group \"{PILE_TITLE[r.verdict]}\": {self._pile_line()}",
            {"pile": r.verdict, "reasons": r.reasons, "drugs": r.drugs, "handles": r.handles})

        if r.family_others:
            others = ", ".join(r.family_others)
            add("biology",
                f"{sym} stands in for the {r.family}* gene family on this disease's docket: "
                f"{others} are also associated with {self.disease} at similar scores and were "
                f"folded into this row. Symbols sharing a prefix are often subunits of one "
                f"complex or members of one receptor family, so a programme against {sym} may be "
                f"a programme against the whole family, or may need subunit selectivity.",
                {"family": r.family, "members": r.family_others})
        return ev

    def _pile_line(self) -> str:
        r = self.row
        if r.verdict == "pursued":
            return (f"{r.drugs} drug{'' if r.drugs == 1 else 's'} or clinical candidate"
                    f"{'' if r.drugs == 1 else 's'} already act on it, so whatever else it is, "
                    f"it is not neglected.")
        if r.reasons:
            return ("it is overlooked, and the data shows something that may explain why — "
                    + "; ".join(r.reasons) + ".")
        handles = ", ".join(r.handles) or "a tractable handle"
        return ("it is overlooked and nothing in the data explains why: it is not flagged as a "
                f"core essential gene, has no curated safety liability, and has a way in "
                f"({handles}).")

    # ---------------------------------------------------------- court brief --
    def brief(self, role: str) -> str:
        """The preamble each agent sees. Facts first, then that agent's charge."""
        r = self.row
        charge = {
            "bull": (f"Your case must therefore include why {r.symbol} has been passed over. Argue "
                     "that the neglect is ACCIDENTAL — attention followed the crowd, not the "
                     "biology — and answer the screen's stated reason head on if it has one."),
            "bear": (f"Your case must therefore include why {r.symbol} has been passed over. Argue "
                     "that the neglect is EARNED: that the field's silence is itself a signal, and "
                     "that the screen's stated reason is the real obstacle a programme would hit. "
                     "Do not treat a low paper count as a fault on its own — say what the papers "
                     "that exist, or the ones that were never written, imply."),
            "judge": (f"Your rationale must state plainly whether the neglect of {r.symbol} is "
                      "EARNED or ACCIDENTAL, and name the fact that settles it. A target can be "
                      "worth pursuing precisely because it was overlooked, and it can be "
                      "overlooked for a reason that still holds."),
        }[role]
        return (
            "\n=== HOW THIS CASE REACHED THE COURT ===\n"
            f"Nobody chose {r.symbol}. A neglect screen ranked the top {self.considered} targets "
            f"Open Targets associates with {self.disease} by evidence x (1 - attention), and "
            f"{r.symbol} came {self.rank} of {self.kept}: association score {r.evidence:.2f}, "
            f"{r.literature:,} publications, {r.drugs} drug{'' if r.drugs == 1 else 's'} in "
            f"development. The screen placed it in \"{PILE_TITLE[r.verdict]}\": {self._pile_line()}\n"
            f"The screen's numbers are exhibits NEG-1 to NEG-3 in the case file; cite them like "
            f"any other.\n{charge}\n"
        )


def find_target(disease: str, symbol: str, settings: Settings, top: int = 50,
                log=print) -> ScreenFinding | None:
    """Re-run the screen and locate one target on the resulting docket.

    The screen is re-run rather than trusting numbers sent by a client: a
    browser must not be able to put text of its choosing into an agent's
    prompt. Open Targets responses are cached, so a docket opened moments ago
    costs nothing to recompute. Returns None when the target is not on the
    docket (ranked below `top`, or under the evidence floor).
    """
    efo_id, name, rows, _ = screen(disease, settings, top=top, log=log)
    want = symbol.upper()
    for i, r in enumerate(rows, 1):
        if r.symbol.upper() == want:
            busiest = max(rows, key=lambda x: x.literature)
            return ScreenFinding(row=r, disease=name, efo_id=efo_id, rank=i, kept=len(rows),
                                 considered=top, busiest=(busiest.symbol, busiest.literature))
    return None
