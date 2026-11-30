"""Command line entry point.

    tribunal judge PCSK9 --disease hypercholesterolemia
    tribunal judge PCSK9 --provider mock          # offline, no API key needed
    tribunal evidence CETP                         # just show the evidence ledger (no LLM)
    tribunal screen "Parkinson disease"            # rank targets by neglect (no LLM)
    tribunal models                                # list Gemini models your key can use
"""

from __future__ import annotations

import argparse
import sys

from .config import Settings


def main(argv: list[str] | None = None) -> None:
    p = argparse.ArgumentParser(prog="tribunal", description="Multi-agent drug target tribunal")
    sub = p.add_subparsers(dest="cmd", required=True)

    j = sub.add_parser("judge", help="Run the full tribunal on a target")
    j.add_argument("target", help="Gene symbol, e.g. PCSK9")
    j.add_argument("--disease", "-d", help="Disease to judge against (default: top Open Targets association)")
    j.add_argument("--rounds", "-r", type=int, default=2, help="Debate rounds (each = 2 LLM calls). Default 2")
    j.add_argument("--provider", choices=["gemini", "mock"], help="Override TRIBUNAL_PROVIDER")
    j.add_argument("--no-cache", action="store_true", help="Ignore cached LLM responses")
    j.add_argument("--from-screen", action="store_true",
                   help="Treat the target as one the neglect screen surfaced: enter its docket row "
                        "into evidence and charge both sides with arguing whether the neglect is earned "
                        "(requires --disease)")

    e = sub.add_parser("evidence", help="Gather and print the evidence ledger only (no LLM calls)")
    e.add_argument("target")
    e.add_argument("--disease", "-d")

    s_ = sub.add_parser("screen", help="Rank a disease's targets by how neglected they are (no LLM calls)")
    s_.add_argument("disease", help='Disease name, e.g. "Parkinson disease"')
    s_.add_argument("--top", "-n", type=int, default=50, help="How many associated targets to screen. Default 50")
    s_.add_argument("--no-collapse", action="store_true", help="Keep every member of a gene family")

    sub.add_parser("models", help="List Gemini models available to your API key")

    args = p.parse_args(argv)
    settings = Settings.from_env()

    if args.cmd == "models":
        from .llm.gemini import list_models

        if not settings.gemini_api_key:
            sys.exit("Set GEMINI_API_KEY first.")
        print("\n".join(list_models(settings.gemini_api_key)))

    elif args.cmd == "evidence":
        from .sources import gather

        case, evidence = gather(args.target, args.disease, settings)
        print(f"\nCASE: {case.title}\n")
        for ev in evidence:
            print(ev.as_prompt_line(), "\n")

    elif args.cmd == "screen":
        from .screen import render, screen

        _, name, rows, warn = screen(args.disease, settings, top=args.top,
                                     collapse=not args.no_collapse)
        if warn:
            print(f"\n! {warn}")
        if rows:
            print(render(name, rows))

    elif args.cmd == "judge":
        from .llm import get_llm
        from .pipeline import run_case, save

        llm = get_llm(settings, provider=args.provider, use_cache=not args.no_cache)
        print(f"Target Tribunal: {args.target} | {llm.name}:{llm.model} | {args.rounds} debate rounds "
              f"(~{4 + 2 * args.rounds + 1} LLM calls)")
        if args.from_screen and not args.disease:
            sys.exit("--from-screen needs --disease: the screen ranks targets within one disease.")
        run = run_case(args.target, args.disease, llm, settings, rounds=args.rounds,
                       from_screen=args.from_screen)
        out = save(run, settings.runs_dir)
        v = run.verdict
        print(f"\n{'=' * 60}\nVERDICT: {v.decision.upper()}  (confidence {v.confidence:.0%})\n{v.rationale}\n")
        print(f"Scorecard: {v.scorecard.model_dump()}")
        if run.warnings:
            print(f"Citation warnings: {[(w.agent, w.invalid_ids) for w in run.warnings]}")
        print(f"LLM calls: {llm.calls_made} (cache hits: {llm.cache_hits})")
        print(f"\nFull report: {out / 'report.md'}\nStructured:  {out / 'run.json'}")


if __name__ == "__main__":
    main()
