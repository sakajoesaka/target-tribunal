/**
 * Turns structured agent output into courtroom "beats": one line of dialogue
 * each, with a speaker, cited exhibits, an optional stamp and a credibility
 * shift. Pure function of the trial state, so it works the same for a
 * finished demo run and for a live run that is still streaming in.
 *
 * Every game mechanic is grounded in pipeline data:
 *   VERIFIED   point cites exhibits that exist in the ledger
 *   UNCITED    point cites nothing (background knowledge, low weight)
 *   STRUCK     the backend removed fabricated exhibit IDs (citation warning)
 *   CONCESSION the speaker gave ground to the other side
 */

import type { Who } from "./cast";
import { INVESTIGATORS, type TrialState, type Turn } from "./types";

export type StampKind = "verified" | "uncited" | "struck" | "challenged" | "overstated" | "concession" | "gavel";

export interface Beat {
  key: string;
  who: Who;
  phase: string;
  text: string;
  cites: string[];
  stamp?: { kind: StampKind; label: string; detail: string };
  /** Credibility shift toward the Bull (positive) or the Bear (negative). */
  delta: number;
  /** Index into trial.turns, when this beat came from a debate turn. */
  turn?: number;
}

// Text only. The tick, query and cross that used to sit in these strings are
// drawn as 8x8 bitmaps instead (components/PixelMark), because a font glyph at
// this size is an anti-aliased curve in the middle of a pixel-art scene.
const STAMP_LABEL: Record<StampKind, string> = {
  verified: "Verified",
  uncited: "Uncited",
  struck: "Struck",
  challenged: "Unsupported",
  overstated: "Overstated",
  concession: "Concession",
  gavel: "Deliberating",
};

/** What a clerk ruling costs the side that made the claim. */
const PENALTY: Record<"unsupported" | "overstated", number> = { unsupported: 10, overstated: 5 };

// The dialogue box holds 4 lines (~180 characters of VT323 at 28px). Measured in Chrome.
const MAX_CHARS = 170;

function stamp(kind: StampKind, detail: string): Beat["stamp"] {
  return { kind, label: STAMP_LABEL[kind], detail };
}

/** Split long text into dialogue pages at sentence (then word) boundaries. */
export function paginate(text: string, max = MAX_CHARS): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return [clean];
  const sentences = clean.match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g) ?? [clean];
  const pages: string[] = [];
  let cur = "";
  for (const s of sentences) {
    if ((cur + s).trim().length <= max) {
      cur += s;
      continue;
    }
    if (cur.trim()) pages.push(cur.trim());
    cur = s;
    while (cur.trim().length > max) {
      const cut = cur.lastIndexOf(" ", max);
      pages.push(cur.slice(0, cut > 0 ? cut : max).trim() + "…");
      cur = cur.slice(cut > 0 ? cut : max);
    }
  }
  if (cur.trim()) pages.push(cur.trim());
  // Don't leave a tiny orphan page ("cholesterol."): fold it into the previous one.
  if (pages.length > 1 && pages[pages.length - 1].length < 50 &&
      pages[pages.length - 2].length + pages[pages.length - 1].length <= max + 12) {
    const tail = pages.pop()!;
    pages[pages.length - 1] = pages[pages.length - 1].replace(/…$/, "") + " " + tail;
  }
  return pages;
}

function pushPaged(out: Beat[], base: Omit<Beat, "text" | "key">, text: string, key: string) {
  paginate(text).forEach((page, i) => {
    out.push({ ...base, key: `${key}.${i}`, text: page, ...(i > 0 ? { stamp: undefined, delta: 0 } : {}) });
  });
}

function firstSentences(text: string, max = 260): string {
  const parts = text.match(/[^.!?]+[.!?]+/g) ?? [text];
  let out = "";
  for (const p of parts) {
    if ((out + p).length > max && out) break;
    out += p;
  }
  return out.trim();
}

export function buildBeats(s: TrialState): Beat[] {
  const beats: Beat[] = [];
  if (!s.case) return beats;
  const { target_symbol: target, disease } = s.case;

  pushPaged(beats, { who: "judge", phase: "Opening", cites: [], delta: 0 },
    `Court is in session. The question: should a biotech start a NEW drug program against ${target} to treat ${disease}? ` +
    `${s.evidence.length} exhibits are in evidence.`, "open");

  for (const key of INVESTIGATORS) {
    const r = s.reports[key];
    if (!r) continue;
    const cites = [...new Set(r.findings.flatMap((f) => f.evidence_ids))].slice(0, 4);
    pushPaged(beats, {
      who: key, phase: "Witnesses", cites, delta: 0,
      stamp: cites.length ? stamp("verified", "testimony matches exhibits") : stamp("uncited", "no exhibits cited"),
    }, firstSentences(r.summary), `w-${key}`);
  }

  s.turns.forEach((t: Turn, ti) => {
    const sign = t.agent === "bull" ? 1 : -1;
    const phase = `Round ${t.round}/${s.rounds}`;
    const a = t.argument;
    const ruling = (section: "point" | "rebuttal", i: number) =>
      t.checks?.find((c) => c.section === section && c.i === i && c.verdict !== "supported");

    /** The clerk interrupts the moment a claim outruns its exhibits. */
    const objection = (section: "point" | "rebuttal", i: number) => {
      const c = ruling(section, i);
      if (!c) return;
      const cost = PENALTY[c.verdict as "unsupported" | "overstated"];
      beats.push({
        key: `t${ti}-${section}${i}-clerk`, who: "clerk", phase, cites: c.evidence_ids,
        delta: -sign * cost, turn: ti,
        stamp: stamp(c.verdict === "unsupported" ? "challenged" : "overstated", `−${cost} credibility`),
        text: `${c.verdict === "unsupported" ? "Objection" : "A moment"}. ${c.reason}`,
      });
    };

    a.points.slice(0, 3).forEach((p, i) => {
      const cited = p.evidence_ids.length > 0;
      const faulted = !!ruling("point", i);
      // a claim the clerk is about to strike earns nothing for being cited
      const d = faulted ? 0 : cited ? 8 : 2;
      pushPaged(beats, {
        who: t.agent, phase, cites: p.evidence_ids, delta: sign * d, turn: ti,
        stamp: faulted
          ? undefined
          : cited
            ? stamp("verified", `+${d} credibility`)
            : stamp("uncited", "background knowledge, low weight"),
      }, p.claim, `t${ti}-p${i}`);
      objection("point", i);
    });

    a.rebuttals.slice(0, 2).forEach((p, i) => {
      const cited = p.evidence_ids.length > 0;
      const faulted = !!ruling("rebuttal", i);
      const d = faulted ? 0 : cited ? 6 : 2;
      pushPaged(beats, {
        who: t.agent, phase, cites: p.evidence_ids, delta: sign * d, turn: ti,
        stamp: faulted
          ? undefined
          : cited
            ? stamp("verified", `rebuttal, +${d} credibility`)
            : stamp("uncited", "rebuttal without exhibits"),
      }, p.claim, `t${ti}-r${i}`);
      objection("rebuttal", i);
    });

    const warning = s.warnings.find((w) => w.agent === `${t.agent} r${t.round}`);
    if (warning) {
      beats.push({
        key: `t${ti}-struck`, who: "judge", phase, cites: [], delta: -sign * 12, turn: ti,
        stamp: stamp("struck", `${warning.invalid_ids.length} fake exhibit${warning.invalid_ids.length > 1 ? "s" : ""}`),
        text: `Order! Exhibit ${warning.invalid_ids.join(", ")} does not exist. Struck from the record.`,
      });
    }

    a.concessions.slice(0, 1).forEach((c, i) => {
      pushPaged(beats, {
        who: t.agent, phase, cites: [], delta: -sign * 4, turn: ti,
        stamp: stamp("concession", `ground given to the ${t.agent === "bull" ? "Bear" : "Bull"}`),
      }, c, `t${ti}-c${i}`);
    });
  });

  if (s.verdict) {
    const sc = s.verdict.scorecard;
    beats.push({
      key: "close", who: "judge", phase: "Verdict", cites: [], delta: 0, stamp: stamp("gavel", "the court has heard enough"),
      text: `Order. Genetic evidence: ${sc.genetic_evidence} of 5. Differentiation: ${sc.differentiation} of 5. The court is ready to rule.`,
    });
  }
  return beats;
}

/** Bull's share of the credibility meter after each beat (5..95). */
export function meterAt(beats: Beat[], step: number): number {
  let bull = 50;
  for (let i = 0; i <= step && i < beats.length; i++) bull += beats[i].delta;
  return Math.max(5, Math.min(95, bull));
}

/** Who the court is waiting on while a live run is still streaming. */
export function waitingOn(s: TrialState): string | null {
  if (s.verdict || s.error) return null;
  if (s.phase === "verdict") return "The judge is deliberating";
  if (s.phase !== "debate") return "The witnesses are still testifying";
  const next = s.turns.length % 2 === 0 ? "Bull" : "Bear";
  return `The ${next} is preparing an argument`;
}

/**
 * What each character is privately thinking at this point in the trial.
 * Everything here is real model output: the debaters' asides, the clerk's last
 * ruling, a witness's own stated gap. Nothing is invented for flavour.
 */
export function thoughtsAt(s: TrialState, beats: Beat[], step: number): Partial<Record<Who, string>> {
  const seen = beats.slice(0, step + 1);
  const out: Partial<Record<Who, string>> = {};

  for (const side of ["bull", "bear"] as const) {
    const last = [...seen].reverse().find((b) => b.turn !== undefined && s.turns[b.turn]?.agent === side);
    const aside = last?.turn !== undefined ? s.turns[last.turn]?.argument.aside : undefined;
    out[side] = aside || "Weighing what the exhibits will actually carry.";
  }

  const lastTurnSeen = [...seen].reverse().find((b) => b.turn !== undefined)?.turn;
  const rulings = s.turns
    .slice(0, lastTurnSeen === undefined ? 0 : lastTurnSeen + 1)
    .flatMap((t) => t.checks ?? [])
    .filter((c) => c.verdict !== "supported");
  out.clerk = rulings.length
    ? `${rulings[rulings.length - 1].reason} That is ${rulings.length} claim${rulings.length > 1 ? "s" : ""} now that the exhibits do not carry.`
    : "Every citation so far says what the speaker claims it says.";

  const atVerdict = seen.some((b) => b.key === "close");
  out.judge = atVerdict && s.verdict
    ? s.verdict.aside || "I have what I need to rule."
    : "Listening. I will score each dimension before I decide anything.";

  for (const key of INVESTIGATORS) {
    const r = s.reports[key];
    if (!r) continue;
    out[key] = r.gaps[0]
      ? `What my evidence could not tell me: ${r.gaps[0]}`
      : r.findings[0]?.statement ?? "My report is filed.";
  }
  return out;
}
