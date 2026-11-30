"""Core data types.

Two kinds of model live here:
  * Evidence / CaseFile are built deterministically by code from database
    records. The LLM never writes evidence, so it cannot invent facts there.
  * Everything an agent produces (findings, arguments, verdicts) is an LLM
    output schema and must cite evidence by ID. Citations are validated after
    each call (see agents/citations.py).
"""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field

# "attention" is how much the field has written about a target. It is not a
# property of the biology, which is why it is its own category: the neglect
# screen puts it into evidence so the court can argue about whether being
# ignored is informative or accidental.
Category = Literal["biology", "genetics", "chemistry", "clinical", "safety", "attention"]


# ---------------------------------------------------------------- evidence --
class Evidence(BaseModel):
    id: str  # e.g. "GEN-2", "CT-NCT01234567"
    category: Category
    source: str  # "Open Targets", "ChEMBL", "ClinicalTrials.gov"
    statement: str  # human-readable fact, phrased neutrally
    url: str | None = None
    data: dict[str, Any] = Field(default_factory=dict)  # raw values, for the UI later

    def as_prompt_line(self) -> str:
        return f"[{self.id}] ({self.source}) {self.statement}"


class Case(BaseModel):
    """What the tribunal is judging: modulating `target` to treat `disease`."""

    target_symbol: str
    target_id: str  # Ensembl gene ID
    target_name: str
    disease: str

    @property
    def title(self) -> str:
        return f"{self.target_symbol} for {self.disease}"


# --------------------------------------------------- agent output schemas --
Strength = Literal["strong", "moderate", "weak"]
Direction = Literal["supports", "undermines", "neutral"]


class Finding(BaseModel):
    statement: str = Field(description="One specific, factual conclusion drawn from the evidence.")
    evidence_ids: list[str] = Field(description="IDs of the evidence items this rests on, e.g. GEN-1.")
    direction: Direction = Field(description="Does this support or undermine pursuing the target for this disease?")
    strength: Strength


class InvestigatorReport(BaseModel):
    summary: str = Field(description="2-4 sentence summary of what this evidence says about the case.")
    findings: list[Finding]
    gaps: list[str] = Field(description="Important things the evidence does NOT tell us.")


class Point(BaseModel):
    claim: str
    evidence_ids: list[str] = Field(description="Supporting evidence IDs. Empty list = uncited background knowledge.")


class Argument(BaseModel):
    headline: str = Field(description="One-sentence thesis for this turn.")
    points: list[Point]
    rebuttals: list[Point] = Field(description="Direct responses to the opponent's previous points. Empty in opening statements.")
    concessions: list[str] = Field(description="Opponent points you accept as valid. Honesty is rewarded by the judge.")
    aside: str = Field(
        description="One short private thought, in character, about how the debate is going: what worries you, "
        "or what you plan to do next. Never spoken aloud in court."
    )


# ----------------------------------------------- the clerk's evidence check --
ClaimVerdict = Literal["supported", "overstated", "unsupported"]


class ClaimCheck(BaseModel):
    """The clerk's ruling on one cited claim (what the LLM returns)."""

    index: int = Field(description="The number of the claim being judged, exactly as given to you.")
    verdict: ClaimVerdict
    reason: str = Field(description="One sentence naming precisely what the exhibits do or do not show.")


class FactCheck(BaseModel):
    checks: list[ClaimCheck]


class CheckedClaim(BaseModel):
    """A claim paired with the clerk's ruling on it (what we store and show)."""

    section: Literal["point", "rebuttal"]
    i: int
    claim: str
    evidence_ids: list[str]
    verdict: ClaimVerdict
    reason: str


class Scorecard(BaseModel):
    """Each dimension scored 1 (very poor) to 5 (excellent)."""

    genetic_evidence: int = Field(description="1-5: strength of human genetic/causal evidence linking target to disease.")
    biology_and_mechanism: int = Field(description="1-5: how well the mechanism explains disease benefit.")
    tractability: int = Field(description="1-5: can we make a drug that hits it (any modality)?")
    safety: int = Field(description="1-5: 5 = few/no expected on-target safety concerns.")
    clinical_precedent: int = Field(
        description="1-5 for what human testing has shown about this mechanism. "
        "5 = approved drug or positive phase 3; 4 = positive early clinical data; "
        "3 = NOT YET TESTED in humans — absence of data is not failure, score it here; "
        "2 = mixed or inconclusive clinical results; "
        "1 = repeated well-powered clinical failures OF THIS MECHANISM (not trials stopped for "
        "business, recruitment or unrelated reasons)."
    )
    differentiation: int = Field(
        description="1-5 for how much room a new programme has. "
        "5 = no approved drug and clear unmet need; 4 = drugs exist but major unmet need remains; "
        "3 = approved drugs exist AND a credible angle remains (new modality, route, population, "
        "better safety or durability); 2 = crowded and the angle is weak; "
        "1 = saturated with approved drugs and no credible angle you can name."
    )


class Verdict(BaseModel):
    decision: Literal["pursue", "watch", "kill"]
    scorecard: Scorecard
    confidence: float = Field(description="0.0 to 1.0")
    rationale: str = Field(description="3-6 sentences explaining the decision.")
    decisive_points: list[Point] = Field(description="The evidence-backed points that decided the case.")
    strongest_bull_point: str
    strongest_bear_point: str
    aside: str = Field(description="One short private remark, in character, as you hand down the ruling.")
    what_would_change_my_mind: list[str] = Field(description="Specific evidence or experiments that would flip the verdict.")


# ----------------------------------------------------------- run record --
class CitationWarning(BaseModel):
    agent: str
    invalid_ids: list[str]


class DebateTurn(BaseModel):
    agent: Literal["bull", "bear"]
    round: int
    argument: Argument
    checks: list[CheckedClaim] = Field(default_factory=list)


class CaseFile(BaseModel):
    case: Case
    evidence: list[Evidence]
    reports: dict[str, InvestigatorReport] = Field(default_factory=dict)

    def evidence_ids(self) -> set[str]:
        return {e.id for e in self.evidence}

    def evidence_block(self, categories: set[str] | None = None) -> str:
        items = [e for e in self.evidence if categories is None or e.category in categories]
        return "\n".join(e.as_prompt_line() for e in items) or "(no evidence found)"


class TribunalRun(BaseModel):
    case_file: CaseFile
    debate: list[DebateTurn]
    verdict: Verdict
    warnings: list[CitationWarning] = Field(default_factory=list)
    llm: dict[str, Any] = Field(default_factory=dict)  # provider/model/call stats
