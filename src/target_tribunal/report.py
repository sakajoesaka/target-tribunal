"""Markdown report for a finished run. Citations become links to the source record."""

from __future__ import annotations

import re

from .agents.debate import render_turn
from .agents.investigators import render_reports
from .agents.prompts import DEBATE_QUESTION
from .models import TribunalRun

ICON = {"pursue": "🟢 PURSUE", "watch": "🟡 WATCH", "kill": "🔴 KILL"}


def to_markdown(run: TribunalRun) -> str:
    c, v = run.case_file.case, run.verdict
    urls = {e.id: e.url for e in run.case_file.evidence if e.url}

    def link(text: str) -> str:
        return re.sub(r"\[([A-Z]+-[A-Za-z0-9._-]+)\]",
                      lambda m: f"[{m.group(1)}]({urls[m.group(1)]})" if m.group(1) in urls else m.group(0), text)

    sc = v.scorecard.model_dump()
    lines = [
        f"# Target Tribunal: {c.title}",
        f"_{DEBATE_QUESTION.format(target=c.target_symbol, target_name=c.target_name, disease=c.disease)}_",
        "",
        f"## Verdict: {ICON[v.decision]} (confidence {v.confidence:.0%})",
        v.rationale,
        "",
        "| Dimension | Score (1-5) |", "|---|---|",
        *[f"| {k.replace('_', ' ').title()} | {'●' * s}{'○' * (5 - s)} {s} |" for k, s in sc.items()],
        "",
        "**Decisive points**",
        *[link(f"- {p.claim}" + (" " + " ".join(f"[{i}]" for i in p.evidence_ids) if p.evidence_ids else " _(uncited)_"))
          for p in v.decisive_points],
        "",
        f"**Strongest Bull point:** {v.strongest_bull_point}",
        "",
        f"**Strongest Bear point:** {v.strongest_bear_point}",
        "",
        "**What would change the verdict**",
        *[f"- {x}" for x in v.what_would_change_my_mind],
        "",
        "## Debate transcript",
        *[link(render_turn(t)) + "\n" for t in run.debate],
        "## Investigator reports",
        link(render_reports(run.case_file)),
        "",
        "## Evidence ledger",
        *[f"- **{e.id}** ({e.source}) {e.statement}" + (f" [link]({e.url})" if e.url else "") for e in run.case_file.evidence],
        "",
        "## Run info",
        f"- LLM: {run.llm}",
        f"- Citation warnings: {', '.join(f'{w.agent}: {w.invalid_ids}' for w in run.warnings) or 'none'}",
    ]
    return "\n".join(lines)
