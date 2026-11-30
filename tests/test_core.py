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


# ---------------------------------------------------------------- neglect screen

def _raw(symbol, score, lit, drugs=0, essential=False, liabilities=0, handles=("High-Quality Pocket",)):
    return {
        "score": score,
        "target": {
            "id": f"ENSG-{symbol}", "approvedSymbol": symbol, "approvedName": f"{symbol} protein",
            "isEssential": essential,
            "tractability": [{"label": h, "modality": "SM", "value": True} for h in handles],
            "literatureOcurrences": {"count": lit, "earliestPubYear": 1990},
            "drugAndClinicalCandidates": {"count": drugs, "rows": []},
            "safetyLiabilities": [{"event": f"e{i}"} for i in range(liabilities)],
        },
    }


def test_attention_is_log_scaled_between_the_anchors():
    from target_tribunal.screen import LIT_CEILING, LIT_FLOOR, _attention

    assert _attention(0) == 0.0
    assert _attention(LIT_FLOOR) == 0.0
    assert _attention(LIT_CEILING) == 1.0
    assert _attention(10 * LIT_CEILING) == 1.0          # clamped, not extrapolated
    mid = _attention(int((LIT_FLOOR * LIT_CEILING) ** 0.5))
    assert 0.45 < mid < 0.55                            # geometric midpoint sits mid-scale
    # a 50x difference in attention must separate two equally-evidenced targets
    assert _attention(966) < _attention(50_486) - 0.3


def test_row_classifies_pursued_hard_and_overlooked():
    from target_tribunal.screen import _row

    assert _row(_raw("DRUGGED", 0.8, 500, drugs=3)).verdict == "pursued"
    assert _row(_raw("ESSENTIAL", 0.8, 500, essential=True)).verdict == "hard"
    assert _row(_raw("NOHANDLE", 0.8, 500, handles=())).verdict == "hard"
    assert _row(_raw("RISKY", 0.8, 500, liabilities=4)).verdict == "hard"
    clean = _row(_raw("CLEAN", 0.8, 500))
    assert clean.verdict == "overlooked" and clean.reasons == []
    # being pursued outranks every difficulty reason, and the reason is still recorded
    both = _row(_raw("BOTH", 0.8, 500, drugs=2, essential=True))
    assert both.verdict == "pursued" and both.reasons


def test_neglect_ranks_strong_evidence_with_little_attention_first():
    from target_tribunal.screen import _row

    ignored = _row(_raw("IGNORED", 0.82, 966))
    crowded = _row(_raw("CROWDED", 0.87, 50_486))
    assert ignored.neglect > crowded.neglect     # despite the lower association score
    assert _row(_raw("SATURATED", 0.9, 200_000)).neglect == 0.0


def test_family_key_separates_superfamilies_but_groups_subunits():
    from target_tribunal.screen import _family_key

    assert _family_key("NDUFS5") == _family_key("NDUFA8") == "NDUF"
    assert _family_key("GRIN2A") == _family_key("GRIN3B") == "GRIN"
    # cutting at the first digit would make both of these "SLC"
    assert _family_key("SLC30A8") != _family_key("SLC2A1")
    assert _family_key("VPS13C") != _family_key("VPS35")
    assert _family_key("P53") == ""              # too short to be a family


def test_collapse_keeps_the_most_neglected_family_member_only():
    from target_tribunal.screen import _row, collapse_families

    rows = [_row(_raw(s, 0.6, lit)) for s, lit in
            [("NDUFS5", 411), ("NDUFA8", 516), ("NDUFB7", 446), ("ATP13A2", 1931)]]
    out = collapse_families(rows)

    assert [r.symbol for r in out] == ["NDUFS5", "ATP13A2"]
    head = out[0]
    assert head.family == "NDUF" and sorted(head.family_others) == ["NDUFA8", "NDUFB7"]
    # a target with no family of its own is never folded away
    assert out[1].family_others == []
