"""Offline tests: no network, no API key."""

from dataclasses import replace

from target_tribunal import pipeline
from target_tribunal.agents.citations import enforce
from target_tribunal.config import Settings
from target_tribunal.llm.mock import MockLLM
from target_tribunal.agents.clerk import check_turn, render_findings
from target_tribunal.models import Argument, Case, CaseFile, DebateTurn, Evidence, Point

CASE = Case(target_symbol="GENE1", target_id="ENSG0001", target_name="test gene", disease="test disease")
EVIDENCE = [
    Evidence(id="GEN-1", category="genetics", source="Open Targets", statement="Strong association."),
    Evidence(id="CHEM-1", category="chemistry", source="ChEMBL", statement="50 potent compounds."),
    Evidence(id="CT-NCT0001", category="clinical", source="ClinicalTrials.gov", statement="Phase 2 terminated."),
    Evidence(id="SAFE-1", category="safety", source="Open Targets", statement="Cardiac liability."),
]


def test_enforce_strips_hallucinated_ids():
    arg = Argument(
        headline="h",
        points=[Point(claim="a", evidence_ids=["GEN-1", "FAKE-9", "[CHEM-1]"])],
        rebuttals=[Point(claim="b", evidence_ids=["CT-NOPE"])],
        concessions=[],
        aside="thinking",
    )
    w = enforce(arg, {e.id for e in EVIDENCE}, "bull")
    assert arg.points[0].evidence_ids == ["GEN-1", "CHEM-1"]  # bracketed form normalised
    assert arg.rebuttals[0].evidence_ids == []
    assert w is not None and w.invalid_ids == ["CT-NOPE", "FAKE-9"]


def test_enforce_returns_none_when_clean():
    arg = Argument(headline="h", points=[Point(claim="a", evidence_ids=["GEN-1"])], rebuttals=[], concessions=[], aside="x")
    assert enforce(arg, {"GEN-1"}, "bear") is None


def test_full_pipeline_offline(tmp_path, monkeypatch):
    monkeypatch.setattr(pipeline, "gather", lambda *a, **k: (CASE, EVIDENCE))
    settings = replace(Settings.from_env(), cache_dir=tmp_path / "cache", runs_dir=tmp_path / "runs")
    llm = MockLLM(model="mock")

    run = pipeline.run_case("GENE1", None, llm, settings, rounds=2, log=lambda *_: None)

    assert set(run.case_file.reports) == {"biologist", "geneticist", "chemist", "clinician"}
    assert [(t.agent, t.round) for t in run.debate] == [("bull", 1), ("bear", 1), ("bull", 2), ("bear", 2)]
    assert run.verdict.decision in {"pursue", "watch", "kill"}
    # 4 investigators + 4 debate turns + 1 clerk check per turn + 1 judge
    assert llm.calls_made == 4 + 4 + 4 + 1
    valid = {e.id for e in EVIDENCE}
    for t in run.debate:
        for p in t.argument.points:
            assert set(p.evidence_ids) <= valid

    out = pipeline.save(run, settings.runs_dir)
    assert (out / "run.json").exists() and "Verdict" in (out / "report.md").read_text()


def test_clerk_rules_on_cited_claims():
    """The clerk examines cited claims and records a verdict against the turn."""
    cf = CaseFile(case=CASE, evidence=EVIDENCE)
    turn = DebateTurn(
        agent="bull", round=1,
        argument=Argument(
            headline="h",
            points=[Point(claim="genetics are strong", evidence_ids=["GEN-1"])],
            rebuttals=[],
            concessions=[],
            aside="",
        ),
    )
    checks = check_turn(cf, turn, MockLLM(model="mock"))

    assert len(checks) == 1
    assert checks[0].section == "point" and checks[0].i == 0
    assert checks[0].verdict in {"supported", "overstated", "unsupported"}
    assert turn.checks == checks
    assert isinstance(render_findings([turn]), str)


def test_clerk_skips_uncited_claims():
    """An uncited claim has no exhibits to check it against, so it costs no call."""
    cf = CaseFile(case=CASE, evidence=EVIDENCE)
    turn = DebateTurn(
        agent="bear", round=1,
        argument=Argument(headline="h", points=[Point(claim="just a feeling", evidence_ids=[])],
                          rebuttals=[], concessions=[], aside=""),
    )
    llm = MockLLM(model="mock")
    assert check_turn(cf, turn, llm) == []
    assert llm.calls_made == 0
