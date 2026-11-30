"use client";

import { useEffect, useRef, useState } from "react";
import { PILES, fetchScreen, pile, shortReason, why, type ScreenResult, type ScreenRow } from "@/lib/screen";
import { Hud } from "./Stage";
import { Starfield } from "./Starfield";

interface Props {
  /** Pre-filled disease, so the docket can be opened straight from intake. */
  initial?: string;
  live: boolean;
  onTrial: (symbol: string, disease: string) => void;
  onBack: () => void;
}

/**
 * The neglect docket. A disease goes in; its targets come back in three piles.
 *
 * This screen spends no AI quota — every number is Open Targets arithmetic, so
 * a reader can disagree with the ranking by looking at the same columns. Only
 * sending a target to trial costs anything.
 */
export function Docket({ initial, live, onTrial, onBack }: Props) {
  const [disease, setDisease] = useState(initial ?? "Parkinson disease");
  const [result, setResult] = useState<ScreenResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const abort = useRef<AbortController | null>(null);

  const run = async (q: string) => {
    const term = q.trim();
    if (term.length < 2) return;
    abort.current?.abort();
    const ctrl = new AbortController();
    abort.current = ctrl;
    setBusy(true);
    setError(undefined);
    try {
      setResult(await fetchScreen(term, 50, ctrl.signal));
    } catch (e) {
      if (ctrl.signal.aborted) return;
      setResult(null);
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (!ctrl.signal.aborted) setBusy(false);
    }
  };

  // Screen the starting disease once, so the page is never empty on arrival.
  useEffect(() => {
    // Deferred by a microtask: starting the fetch (and its `busy` flag) inside
    // the effect body would make the first paint a cascading re-render.
    void Promise.resolve().then(() => run(initial ?? "Parkinson disease"));
    return () => abort.current?.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- first paint only
  }, []);

  const counts = result
    ? PILES.map((p) => `${pile(result.rows, p.id).length} ${p.id}`).join(" · ")
    : "";

  return (
    <div style={{ height: 800, display: "flex", flexDirection: "column", position: "relative" }}>
      <Starfield count={60} seed={5} />
      <Hud
        phase="Neglect screen"
        title={result ? result.disease.toUpperCase() : "—"}
        right={<span className="pixel muted" style={{ fontSize: 10 }}>{counts}</span>}
      />

      <div style={{ position: "relative", padding: "16px 24px 0", display: "flex", gap: 14, alignItems: "flex-end" }}>
        <form
          onSubmit={(e) => { e.preventDefault(); run(disease); }}
          style={{ display: "flex", gap: 12, alignItems: "flex-end", flex: 1 }}
        >
          <label style={{ display: "flex", flexDirection: "column", gap: 8, flex: 1, maxWidth: 520 }}>
            <span className="pixel" style={{ fontSize: 10, color: "var(--bear)" }}>Disease</span>
            <input
              className="field"
              value={disease}
              onChange={(e) => setDisease(e.target.value)}
              maxLength={120}
              required
              aria-label="Disease to screen"
            />
          </label>
          <button type="submit" className="btn btn-primary" disabled={busy} style={{ minHeight: 56 }}>
            {busy ? "Screening…" : "Screen"}
          </button>
        </form>
        <p className="muted" style={{ margin: 0, fontSize: 19, lineHeight: "22px", maxWidth: 560, textAlign: "right" }}>
          Neglect = how strong the evidence is, times how little has been written about it.
          No AI is used here; pick a target to put it on trial.
        </p>
        <button type="button" className="btn btn-ghost" onClick={onBack}>← Back</button>
      </div>

      {error && (
        <div className="error-box" role="alert" style={{ position: "relative", margin: "14px 24px 0" }}>{error}</div>
      )}
      {result?.warning && (
        <div className="error-box" role="status" style={{ position: "relative", margin: "14px 24px 0", borderColor: "var(--bear)" }}>
          {result.warning}
        </div>
      )}

      <div
        style={{
          position: "relative", flex: 1, minHeight: 0, margin: "16px 24px 24px",
          display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 16,
        }}
      >
        {PILES.map((p) => {
          const rows = result ? pile(result.rows, p.id) : [];
          return (
            <section key={p.id} className="panel pile" aria-label={p.title}>
              <header className="pile-head">
                <span className="pixel" style={{ fontSize: 11, color: p.color }}>{p.title}</span>
                <span className="pixel muted" style={{ fontSize: 10 }}>{rows.length}</span>
              </header>
              <p className="muted pile-blurb">{p.blurb}</p>
              <div className="pile-list pixel-scroll">
                {busy && !result && <p className="muted" style={{ fontSize: 19, padding: 12 }}>Screening…</p>}
                {!busy && rows.length === 0 && (
                  <p className="muted" style={{ fontSize: 19, padding: 12 }}>Nothing in this pile.</p>
                )}
                {rows.map((r, i) => (
                  <TargetCard
                    key={r.target_id}
                    row={r}
                    rank={i + 1}
                    color={p.color}
                    live={live}
                    onTrial={() => result && onTrial(r.symbol, result.disease)}
                  />
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function TargetCard(
  { row, rank, color, live, onTrial }:
  { row: ScreenRow; rank: number; color: string; live: boolean; onTrial: () => void },
) {
  const [open, setOpen] = useState(false);
  return (
    <article className={`target-card${open ? " open" : ""}`}>
      <button
        type="button"
        className="target-head"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-label={`${row.symbol}: ${row.name}`}
      >
        <span className="pixel muted target-rank">{rank}</span>
        <span className="pixel target-sym" style={{ color }}>{row.symbol}</span>
        <span className="neglect-bar" aria-hidden="true">
          <span className="neglect-fill"
            style={{ transform: `scaleX(${Math.max(0.02, row.neglect)})`, background: color }} />
        </span>
        <span className="pixel target-score">{row.neglect.toFixed(2)}</span>
      </button>

      <div className="target-meta muted">
        evidence {row.evidence.toFixed(2)} · {row.literature.toLocaleString()} paper
        {row.literature === 1 ? "" : "s"}
        {row.drugs > 0 && ` · ${row.drugs} drug${row.drugs === 1 ? "" : "s"}`}
        {row.family_others.length > 0 && ` · +${row.family_others.length} ${row.family}* family`}
        {shortReason(row) && (
          <>
            <br />
            <span style={{ color: "var(--bear)" }}>{shortReason(row)}</span>
          </>
        )}
      </div>

      {open && (
        <div className="target-body">
          <p style={{ margin: 0, fontSize: 18, lineHeight: "21px" }}>{row.name}</p>
          <p className="muted" style={{ margin: 0, fontSize: 18, lineHeight: "21px" }}>
            <strong style={{ color: "var(--text)" }}>Why this pile:</strong> {why(row)}
          </p>
          {row.handles.length > 0 && (
            <p className="muted" style={{ margin: 0, fontSize: 18, lineHeight: "21px" }}>
              Ways in: {row.handles.join(", ")}
            </p>
          )}
          {row.first_year && (
            <p className="muted" style={{ margin: 0, fontSize: 18, lineHeight: "21px" }}>
              First mentioned {row.first_year}
            </p>
          )}
          {row.family_others.length > 0 && (
            <p className="muted" style={{ margin: 0, fontSize: 18, lineHeight: "21px" }}>
              Stands for its family here: {row.family_others.join(", ")}
            </p>
          )}
          <button type="button" className="btn btn-primary" onClick={onTrial} disabled={!live} style={{ fontSize: 12 }}>
            Put {row.symbol} on trial ▶
          </button>
          {!live && (
            <span className="muted" style={{ fontSize: 17 }}>Live trials are offline right now.</span>
          )}
        </div>
      )}
    </article>
  );
}
