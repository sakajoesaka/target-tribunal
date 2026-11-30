"""The trial: Bull and Bear argue over N rounds, then the Judge rules."""

from __future__ import annotations

from ..llm import LLM
from ..models import Argument, CaseFile, CitationWarning, DebateTurn, Verdict
from . import prompts
from .citations import cite, enforce
from .clerk import check_turn, render_findings
from .investigators import render_reports


def question(case_file: CaseFile) -> str:
    c = case_file.case
    return prompts.DEBATE_QUESTION.format(target=c.target_symbol, target_name=c.target_name, disease=c.disease)


def render_turn(t: DebateTurn) -> str:
    a = t.argument
    lines = [f"### {t.agent.upper()}, round {t.round}: {a.headline}"]
    lines += [f"- {p.claim}{cite(p.evidence_ids)}" for p in a.points]
    if a.rebuttals:
        lines.append("Rebuttals:")
        lines += [f"- {p.claim}{cite(p.evidence_ids)}" for p in a.rebuttals]
    if a.concessions:
        lines.append("Concedes: " + "; ".join(a.concessions))
    faults = [c for c in t.checks if c.verdict != "supported"]
    if faults:
        lines.append("CLERK RULED AGAINST THIS SPEAKER:")
        lines += [f"- {c.verdict.upper()}: \"{c.claim[:120]}\" — {c.reason}" for c in faults]
    return "\n".join(lines)


def render_transcript(turns: list[DebateTurn]) -> str:
    return "\n\n".join(render_turn(t) for t in turns) or "(the debate has not started)"


def run_debate(case_file: CaseFile, llm: LLM, rounds: int = 2, log=print,
               briefs: dict[str, str] | None = None) -> tuple[list[DebateTurn], list[CitationWarning]]:
    turns: list[DebateTurn] = []
    warnings: list[CitationWarning] = []
    for turn, warning in debate_turns(case_file, llm, rounds, log=log, briefs=briefs):
        turns.append(turn)
        if warning:
            warnings.append(warning)
    return turns, warnings


def debate_turns(case_file: CaseFile, llm: LLM, rounds: int = 2, log=print,
                 briefs: dict[str, str] | None = None):
    """Yield (turn, citation warning or None) one at a time, so callers can stream them.

    `briefs` maps a role ("bull", "bear", "judge") to a preamble explaining how
    the case reached the court. Empty for a target someone nominated directly;
    set when the target came off the neglect docket, so each side is charged
    with arguing whether the neglect was earned (see screen.ScreenFinding).
    """
    turns: list[DebateTurn] = []
    valid = case_file.evidence_ids()
    evidence, reports = case_file.evidence_block(), render_reports(case_file)
    systems = {
        "bull": prompts.BULL_SYSTEM.format(rules=prompts.GROUND_RULES),
        "bear": prompts.BEAR_SYSTEM.format(rules=prompts.GROUND_RULES),
    }

    for r in range(1, rounds + 1):
        for side in ("bull", "bear"):
            log(f"• {side.title()}, round {r}…")
            prompt = prompts.DEBATER_TASK.format(
                question=question(case_file), evidence=evidence, reports=reports,
                transcript=render_transcript(turns), round=r, rounds=rounds,
                instruction=_instruction(r, side), brief=(briefs or {}).get(side, ""),
            )
            arg = llm.complete(systems[side], prompt, Argument, temperature=0.6)
            warning = enforce(arg, valid, f"{side} r{r}")
            turn = DebateTurn(agent=side, round=r, argument=arg)
            log(f"• Clerk is checking {side}'s citations…")
            check_turn(case_file, turn, llm)
            turns.append(turn)
            yield turn, warning


def _instruction(round_: int, side: str) -> str:
    if round_ > 1:
        return prompts.REBUTTAL
    if side == "bull":
        return prompts.OPENING
    return "Give your opening statement. You may already rebut the Bull's opening in `rebuttals`."


def judge(case_file: CaseFile, turns: list[DebateTurn], warnings: list[CitationWarning], llm: LLM, log=print,
          briefs: dict[str, str] | None = None) -> Verdict:
    log("• Judge is deliberating…")
    audit = "\n".join(f"- {w.agent} cited non-existent evidence IDs: {', '.join(w.invalid_ids)} (removed)" for w in warnings)
    prompt = prompts.JUDGE_TASK.format(
        question=question(case_file), evidence=case_file.evidence_block(), reports=render_reports(case_file),
        transcript=render_transcript(turns), audit=audit or "All citations were valid.",
        clerk=render_findings(turns), brief=(briefs or {}).get("judge", ""),
    )
    verdict = llm.complete(prompts.JUDGE_SYSTEM.format(rules=prompts.GROUND_RULES), prompt, Verdict, temperature=0.2)
    if w := enforce(verdict, case_file.evidence_ids(), "judge"):
        warnings.append(w)
    verdict.confidence = max(0.0, min(1.0, verdict.confidence))
    return verdict
