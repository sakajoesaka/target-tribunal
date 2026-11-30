/**
 * Past courtrooms, kept on this device.
 *
 * There are no accounts, so "your history" means this browser's localStorage:
 * it survives closing the tab and does not follow you to another browser or a
 * private window. Each entry holds the whole run, so a past trial replays in
 * full — the same data a live trial produced, with no network and no AI quota.
 *
 * A run is ~60KB of JSON and localStorage gives an origin ~5MB, so the list is
 * capped and the oldest entries are dropped as new ones arrive.
 */

import type { ModeId } from "./modes";
import type { Run } from "./types";

const KEY = "tribunal.history.v1";
const LIMIT = 12;

export interface HistoryEntry {
  id: string;
  /** Epoch ms. Rendered relative, so no timezone handling is needed. */
  at: number;
  mode: ModeId;
  target: string;
  disease: string;
  decision: Run["verdict"]["decision"];
  confidence: number;
  rounds: number;
  exhibits: number;
  run: Run;
}

/** Card-sized summary. The run itself is fetched only when something replays it. */
export type HistorySummary = Omit<HistoryEntry, "run">;

function read(): HistoryEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    const list = raw ? JSON.parse(raw) : [];
    // Anything could be under this key — another version, a hand-edited value.
    // Keep only entries with the fields the UI reads.
    return Array.isArray(list)
      ? list.filter((e) => e && typeof e.id === "string" && e.run?.verdict && e.run?.case_file)
      : [];
  } catch {
    return [];
  }
}

function write(list: HistoryEntry[]) {
  // Trim first, then give ground one entry at a time if the quota is still hit:
  // a full disk must never cost someone the trial they just watched.
  let keep = list.slice(0, LIMIT);
  while (keep.length) {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(keep));
      return;
    } catch {
      keep = keep.slice(0, keep.length - 1);
    }
  }
  try {
    window.localStorage.removeItem(KEY);
  } catch {}
}

/** Newest first, without the run payloads. */
export function listHistory(): HistorySummary[] {
  // Field by field rather than by spread: the run payload is ~60KB and must
  // not ride along into a card, and the compiler checks nothing is forgotten.
  return read().map(({ id, at, mode, target, disease, decision, confidence, rounds, exhibits }) => ({
    id, at, mode, target, disease, decision, confidence, rounds, exhibits,
  }));
}

// ------------------------------------------------------------- as a store --
// localStorage is not reactive and React must not call setState from an effect
// just to read it, so the list is exposed as an external store. `snapshot`
// returns a cached array so its identity is stable between renders, and every
// mutation clears the cache and notifies.
const EMPTY: HistorySummary[] = [];
let cache: HistorySummary[] | null = null;
const listeners = new Set<() => void>();

export function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function snapshot(): HistorySummary[] {
  if (!cache) cache = listHistory();
  return cache;
}

/** The server has no localStorage; an empty list renders the same markup. */
export const serverSnapshot = (): HistorySummary[] => EMPTY;

function changed() {
  cache = null;
  for (const fn of listeners) fn();
}

export function getRun(id: string): Run | undefined {
  return read().find((e) => e.id === id)?.run;
}

/**
 * Record a finished run. Returns the new entry's id, or undefined if this run
 * is already in the list — replaying a trial must not file it a second time.
 */
export function recordRun(run: Run, mode: ModeId): string | undefined {
  if (typeof window === "undefined") return undefined;
  const c = run.case_file.case;
  const id = `${c.target_symbol}|${c.disease}|${run.verdict.decision}|${run.verdict.rationale.slice(0, 40)}`;
  const list = read();
  if (list.some((e) => e.id === id)) return undefined;
  const entry: HistoryEntry = {
    id,
    at: Date.now(),
    mode,
    target: c.target_symbol,
    disease: c.disease,
    decision: run.verdict.decision,
    confidence: run.verdict.confidence,
    rounds: Math.max(1, ...run.debate.map((t) => t.round)),
    exhibits: run.case_file.evidence.length,
    run,
  };
  write([entry, ...list]);
  changed();
  return id;
}

export function forget(id: string) {
  write(read().filter((e) => e.id !== id));
  changed();
}

export function clearHistory() {
  write([]);
  changed();
}

/** "just now", "14 min ago", "3 days ago" — enough to find a trial again. */
export function ago(at: number, now = Date.now()): string {
  const s = Math.max(0, (now - at) / 1000);
  if (s < 90) return "just now";
  const units: [number, string][] = [[60, "min"], [3600, "hour"], [86400, "day"], [604800, "week"]];
  let [div, name] = units[0];
  for (const u of units) if (s >= u[0]) [div, name] = u;
  const n = Math.floor(s / div);
  return `${n} ${name}${n === 1 ? "" : "s"} ago`;
}
