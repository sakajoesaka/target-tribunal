"""Investigation layer: four specialists each analyse their slice of the evidence."""

from __future__ import annotations

from ..llm import LLM
from ..models import CaseFile, CitationWarning, InvestigatorReport
from . import prompts
from .citations import cite, enforce


def investigate_one(key: str, case_file: CaseFile, llm: LLM) -> CitationWarning | None:
    """Run one investigator, store its report on the case file, return any citation warning."""
    spec = prompts.INVESTIGATORS[key]
    c = case_file.case
    system = prompts.INVESTIGATOR_SYSTEM.format(title=spec["title"], focus=spec["focus"], rules=prompts.GROUND_RULES)
    prompt = (
        f"CASE: modulating {c.target_symbol} ({c.target_name}) to treat {c.disease}.\n\n"
        f"=== YOUR EVIDENCE ===\n{case_file.evidence_block(spec['categories'])}\n\n"
        "Write your report."
    )
    report = llm.complete(system, prompt, InvestigatorReport, temperature=0.2)
    case_file.reports[key] = report
    return enforce(report, case_file.evidence_ids(), key)


def investigate(case_file: CaseFile, llm: LLM, log=print) -> list[CitationWarning]:
    warnings: list[CitationWarning] = []
    for key, spec in prompts.INVESTIGATORS.items():
        log(f"• {spec['title']} is analysing {', '.join(sorted(spec['categories']))} evidence…")
        if w := investigate_one(key, case_file, llm):
            warnings.append(w)
    return warnings


def render_reports(case_file: CaseFile) -> str:
    out = []
    for key, r in case_file.reports.items():
        out.append(f"## {prompts.INVESTIGATORS[key]['title']}\n{r.summary}")
        out += [f"- ({f.direction}, {f.strength}) {f.statement}{cite(f.evidence_ids)}" for f in r.findings]
        if r.gaps:
            out.append("Gaps: " + "; ".join(r.gaps))
    return "\n".join(out) or "(none)"
