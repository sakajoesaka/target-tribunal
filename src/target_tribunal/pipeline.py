"""End-to-end orchestration: gather → investigate → debate → judge → save.

`stream_case` yields events as each agent finishes (used by the web API to
stream the trial live); `run_case` consumes the same stream for the CLI.
"""

from __future__ import annotations

import re
from collections.abc import Iterator
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime
from pathlib import Path
from typing import Any

from .agents import prompts
from .agents.debate import debate_turns, judge
from .agents.investigators import investigate_one
from .config import Settings
from .llm import LLM
from .models import CaseFile, TribunalRun
from .report import to_markdown
from .screen import find_target
from .sources import gather

Event = dict[str, Any]


def stream_case(symbol: str, disease: str | None, llm: LLM, settings: Settings, rounds: int = 2,
                from_screen: bool = False) -> Iterator[Event]:
    """Run one trial, yielding an event per agent as it finishes.

    `from_screen` marks a target that came off the neglect docket. The screen is
    then re-run server-side to find this target's row, which is entered into
    evidence (NEG-*) and summarised in a brief for each debater and the judge,
    so the court argues about the neglect instead of rediscovering the biology.
    """
    logs: list[str] = []

    def flush() -> Iterator[Event]:
        while logs:
            yield {"type": "log", "text": logs.pop(0).strip()}

    yield {"type": "phase", "phase": "evidence"}
    case, evidence = gather(symbol, disease, settings, log=logs.append)

    briefs: dict[str, str] = {}
    if from_screen:
        logs.append(f"• Neglect screen: locating {case.target_symbol} on the {case.disease} docket…")
        finding = None
        try:
            finding = find_target(case.disease, case.target_symbol, settings, log=lambda *_: None)
        except Exception as e:  # noqa: BLE001 - the trial is still valid without the brief
            logs.append(f"  screen unavailable: {type(e).__name__}")
        if finding:
            exhibits = finding.evidence()
            evidence += exhibits
            briefs = {role: finding.brief(role) for role in ("bull", "bear", "judge")}
            logs.append(f"  ranked {finding.rank} of {finding.kept}, "
                        f"pile '{finding.row.verdict}': {len(exhibits)} exhibits")
        else:
            logs.append("  not on the current docket; the trial runs without a neglect brief")

    yield from flush()
    case_file = CaseFile(case=case, evidence=evidence)
    yield {"type": "case", "case": case.model_dump(), "evidence": [e.model_dump() for e in evidence]}

    yield {"type": "phase", "phase": "investigation"}
    warnings = []
    # All four work at once and each report is sent the moment it lands.
    for key, spec in prompts.INVESTIGATORS.items():
        yield {"type": "investigating", "agent": key, "title": spec["title"]}
    with ThreadPoolExecutor(max_workers=len(prompts.INVESTIGATORS)) as pool:
        pending = {pool.submit(investigate_one, key, case_file, llm): key for key in prompts.INVESTIGATORS}
        for fut in as_completed(pending):
            key = pending[fut]
            if w := fut.result():
                warnings.append(w)
            yield {
                "type": "report", "agent": key,
                "title": prompts.INVESTIGATORS[key]["title"],
                "report": case_file.reports[key].model_dump(),
            }

    yield {"type": "phase", "phase": "debate"}
    turns = []
    for turn, w in debate_turns(case_file, llm, rounds, log=logs.append, briefs=briefs):
        logs.clear()
        turns.append(turn)
        if w:
            warnings.append(w)
            yield {"type": "warning", "warning": w.model_dump()}
        yield {"type": "turn", "turn": turn.model_dump()}

    yield {"type": "phase", "phase": "verdict"}
    verdict = judge(case_file, turns, warnings, llm, log=logs.append, briefs=briefs)
    logs.clear()
    run = TribunalRun(
        case_file=case_file, debate=turns, verdict=verdict, warnings=warnings,
        llm={"provider": llm.name, "model": llm.model, "calls": llm.calls_made, "cache_hits": llm.cache_hits},
    )
    yield {"type": "verdict", "run": run.model_dump()}


def run_case(symbol: str, disease: str | None, llm: LLM, settings: Settings, rounds: int = 2, log=print,
             from_screen: bool = False) -> TribunalRun:
    labels = {"evidence": "[1/4] Gathering evidence", "investigation": "[2/4] Investigation",
              "debate": f"[3/4] Debate ({rounds} rounds)", "verdict": "[4/4] Verdict"}
    for ev in stream_case(symbol, disease, llm, settings, rounds, from_screen=from_screen):
        match ev["type"]:
            case "phase":
                log("\n" + labels[ev["phase"]])
            case "log":
                log(ev["text"])
            case "investigating":
                log(f"• {ev['title']} is analysing evidence…")
            case "turn":
                t = ev["turn"]
                log(f"• {t['agent'].title()}, round {t['round']}: {t['argument']['headline'][:90]}")
            case "verdict":
                return TribunalRun.model_validate(ev["run"])
    raise RuntimeError("stream ended without a verdict")


def save(run: TribunalRun, runs_dir: Path) -> Path:
    """Writes run.json (full structured record, what the UI reads) and report.md."""
    slug = re.sub(r"[^a-z0-9]+", "-", run.case_file.case.title.lower()).strip("-")
    out = runs_dir / f"{datetime.now():%Y%m%d-%H%M%S}-{slug}"
    out.mkdir(parents=True, exist_ok=True)
    (out / "run.json").write_text(run.model_dump_json(indent=2))
    (out / "report.md").write_text(to_markdown(run))
    return out
