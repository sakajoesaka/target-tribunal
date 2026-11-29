"""The clerk: checks whether a cited exhibit actually supports the claim.

Citation enforcement (citations.py) only proves an exhibit *exists*. That still
lets an agent attach a real exhibit to a claim the exhibit does not make — the
most convincing way an argument can be wrong, because it looks sourced.

The clerk re-reads each cited claim against the full text of only the exhibits
that claim cited, and rules supported / overstated / unsupported. Its findings
go to the judge, which is told to treat an unsupported claim as a serious blow
to that side.

One model call per debate turn, whatever the number of claims in it.
"""

from __future__ import annotations

from ..llm import LLM
from ..models import CaseFile, CheckedClaim, DebateTurn, FactCheck, Point
from . import prompts


def _claims(turn: DebateTurn) -> list[tuple[str, int, Point]]:
    """Cited claims only; an uncited claim has nothing to check it against."""
    out: list[tuple[str, int, Point]] = []
    for i, p in enumerate(turn.argument.points):
        if p.evidence_ids:
            out.append(("point", i, p))
    for i, p in enumerate(turn.argument.rebuttals):
        if p.evidence_ids:
            out.append(("rebuttal", i, p))
    return out


def check_turn(case_file: CaseFile, turn: DebateTurn, llm: LLM) -> list[CheckedClaim]:
    claims = _claims(turn)
    if not claims:
        return []

    by_id = {e.id: e for e in case_file.evidence}
    blocks = []
    for n, (_, _, p) in enumerate(claims, start=1):
        exhibits = "\n".join(
            f"      {by_id[i].as_prompt_line()}" for i in p.evidence_ids if i in by_id
        )
        blocks.append(f"[{n}] CLAIM: {p.claim}\n    CITED EXHIBITS:\n{exhibits}")

    c = case_file.case
    prompt = prompts.FACTCHECK_TASK.format(
        target=c.target_symbol, disease=c.disease, claims="\n\n".join(blocks)
    )
    result = llm.complete(prompts.FACTCHECK_SYSTEM, prompt, FactCheck, temperature=0.1)

    rulings = {c.index: c for c in result.checks}
    checked: list[CheckedClaim] = []
    for n, (section, i, p) in enumerate(claims, start=1):
        r = rulings.get(n)
        if r is None:  # the clerk skipped it; treat as unexamined rather than guessing
            continue
        checked.append(CheckedClaim(
            section=section, i=i, claim=p.claim, evidence_ids=p.evidence_ids,
            verdict=r.verdict, reason=r.reason,
        ))
    turn.checks = checked
    return checked


def render_findings(turns: list[DebateTurn]) -> str:
    """The clerk's findings as the judge sees them."""
    lines = []
    for t in turns:
        for c in t.checks:
            if c.verdict == "supported":
                continue
            side = "Bull" if t.agent == "bull" else "Bear"
            lines.append(
                f"- {side}, round {t.round} — {c.verdict.upper()}: \"{c.claim[:150]}\" "
                f"cited {', '.join(c.evidence_ids)}. Clerk: {c.reason}"
            )
    if not lines:
        return "The clerk found every cited claim to be supported by the exhibits it cited."
    return "\n".join(lines)
