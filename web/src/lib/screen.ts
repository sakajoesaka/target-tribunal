/**
 * The neglect docket: one disease's targets ranked by how overlooked they are.
 *
 * Mirrors target_tribunal.screen.ScreenRow. Nothing here is model output —
 * every number comes from Open Targets, so the ranking is reproducible and the
 * reader can argue with it.
 */

export type Pile = "overlooked" | "hard" | "pursued";

export interface ScreenRow {
  symbol: string;
  target_id: string;
  name: string;
  evidence: number;      // Open Targets association score, 0-1
  literature: number;    // curated papers mentioning this target
  first_year: number | null;
  drugs: number;
  handles: string[];     // tractability buckets that give a way in
  essential: boolean;
  liabilities: number;
  attention: number;     // 0 = ignored, 1 = saturated
  neglect: number;       // evidence x (1 - attention)
  verdict: Pile;
  reasons: string[];
  family: string;
  family_others: string[];
}

export interface ScreenResult {
  diseaseId: string;
  disease: string;
  warning: string | null;
  rows: ScreenRow[];
}

export const PILES: { id: Pile; title: string; blurb: string; color: string }[] = [
  {
    id: "overlooked",
    title: "Overlooked",
    blurb: "Strong evidence, little attention, and no obvious reason why. These are worth a hearing.",
    color: "var(--judge)",
  },
  {
    id: "hard",
    title: "Neglected for a reason",
    blurb: "Also overlooked — but something here explains it. Worth a hearing anyway: the reason may not hold.",
    color: "var(--bear)",
  },
  {
    id: "pursued",
    title: "Already in development",
    blurb: "Someone is working on these, so whatever else they are, they are not neglected.",
    color: "var(--muted)",
  },
];

export async function fetchScreen(disease: string, top = 50, signal?: AbortSignal): Promise<ScreenResult> {
  const url = `/api/screen?disease=${encodeURIComponent(disease)}&top=${top}`;
  const res = await fetch(url, { signal });
  if (!res.ok) {
    // FastAPI puts the human-readable reason in `detail`
    const detail = await res
      .json()
      .then((d) => (typeof d?.detail === "string" ? d.detail : null))
      .catch(() => null);
    throw new Error(detail ?? `The screen failed (HTTP ${res.status}).`);
  }
  return res.json();
}

/** Rows of one pile, most neglected first (the API already sorts, this keeps it explicit). */
export function pile(rows: ScreenRow[], id: Pile): ScreenRow[] {
  return rows.filter((r) => r.verdict === id).sort((a, b) => b.neglect - a.neglect);
}

/** Why this row sits where it does, in one line. */
export function why(r: ScreenRow): string {
  if (r.reasons.length) return r.reasons.join("; ");
  if (r.drugs) return `${r.drugs} drug${r.drugs === 1 ? "" : "s"} or clinical candidate${r.drugs === 1 ? "" : "s"}`;
  // The overlooked pile: the absence of a reason IS the finding, so say what
  // was checked rather than reporting it as a blank.
  return "nothing explains the neglect: not an essential gene, no known safety "
    + "liability, and there is a way in";
}

/** The one short reason a card can show without being expanded. */
export function shortReason(r: ScreenRow): string | null {
  if (!r.reasons.length) return null;
  const first = r.reasons[0];
  const extra = r.reasons.length > 1 ? ` +${r.reasons.length - 1}` : "";
  return first.split(":")[0] + extra;
}
