// Mirrors the Python models in src/target_tribunal/models.py (the shape of run.json).

// "attention" exhibits come from the neglect screen: how much the field has
// written about a target, not a property of the biology.
export type Category = "biology" | "genetics" | "chemistry" | "clinical" | "safety" | "attention";

export interface Evidence {
  id: string;
  category: Category;
  source: string;
  statement: string;
  url?: string | null;
}

export interface Case {
  target_symbol: string;
  target_id: string;
  target_name: string;
  disease: string;
}

export interface Finding {
  statement: string;
  evidence_ids: string[];
  direction: "supports" | "undermines" | "neutral";
  strength: "strong" | "moderate" | "weak";
}

export interface Report {
  summary: string;
  findings: Finding[];
  gaps: string[];
}

export interface Point {
  claim: string;
  evidence_ids: string[];
}

export interface Argument {
  headline: string;
  points: Point[];
  rebuttals: Point[];
  concessions: string[];
  /** The speaker's private thought. Absent in runs made before the clerk existed. */
  aside?: string;
}

export type ClaimVerdict = "supported" | "overstated" | "unsupported";

/** The clerk's ruling on one cited claim. */
export interface CheckedClaim {
  section: "point" | "rebuttal";
  i: number;
  claim: string;
  evidence_ids: string[];
  verdict: ClaimVerdict;
  reason: string;
}

export interface Turn {
  agent: "bull" | "bear";
  round: number;
  argument: Argument;
  checks?: CheckedClaim[];
}

export interface Scorecard {
  genetic_evidence: number;
  biology_and_mechanism: number;
  tractability: number;
  safety: number;
  clinical_precedent: number;
  differentiation: number;
}

export interface Verdict {
  decision: "pursue" | "watch" | "kill";
  scorecard: Scorecard;
  confidence: number;
  rationale: string;
  decisive_points: Point[];
  strongest_bull_point: string;
  strongest_bear_point: string;
  aside?: string;
  what_would_change_my_mind: string[];
}

export interface CitationWarning {
  agent: string;
  invalid_ids: string[];
}

export interface Run {
  case_file: { case: Case; evidence: Evidence[]; reports: Record<string, Report> };
  debate: Turn[];
  verdict: Verdict;
  warnings: CitationWarning[];
  llm: { provider?: string; model?: string; calls?: number; cache_hits?: number };
}

export const INVESTIGATORS = ["biologist", "geneticist", "chemist", "clinician"] as const;
export type InvestigatorKey = (typeof INVESTIGATORS)[number];
export type Phase = "idle" | "evidence" | "investigation" | "debate" | "verdict" | "done";

/** Everything the UI knows about a trial so far. Live runs fill it event by event. */
export interface TrialState {
  mode: "demo" | "live";
  rounds: number;
  phase: Phase;
  case?: Case;
  evidence: Evidence[];
  reports: Partial<Record<InvestigatorKey, Report>>;
  investigating: InvestigatorKey[];
  turns: Turn[];
  warnings: CitationWarning[];
  verdict?: Verdict;
  run?: Run;
  logs: string[];
  error?: string;
}

export const emptyTrial = (mode: TrialState["mode"], rounds: number): TrialState => ({
  mode, rounds, phase: "evidence", evidence: [], reports: {}, investigating: [], turns: [], warnings: [], logs: [],
});

export function trialFromRun(run: Run, mode: TrialState["mode"] = "demo"): TrialState {
  const rounds = Math.max(1, ...run.debate.map((t) => t.round));
  return {
    mode, rounds, phase: "done",
    investigating: [],
    case: run.case_file.case,
    evidence: run.case_file.evidence,
    reports: run.case_file.reports as TrialState["reports"],
    turns: run.debate,
    warnings: run.warnings,
    verdict: run.verdict,
    run,
    logs: [
      `Open Targets: ${run.case_file.case.target_symbol} = ${run.case_file.case.target_id}`,
      `Disease matched: ${run.case_file.case.disease}`,
      `${run.case_file.evidence.length} exhibits entered into evidence`,
      ...INVESTIGATORS.filter((k) => run.case_file.reports[k]).map((k) => `${cap(k)}: report filed`),
    ],
  };
}

export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
