"use client";

import { useEffect, useState } from "react";
import { play } from "@/lib/audio";
import type { Scorecard, TrialState } from "@/lib/types";
import { PixelGavel } from "./PixelGavel";
import { Sprite } from "./Sprite";
import { Starfield } from "./Starfield";
import { Hud } from "./Stage";

const DECISION = {
  pursue: { label: "Pursue", color: "var(--verified)" },
  watch: { label: "Watch", color: "var(--judge)" },
  kill: { label: "Kill", color: "var(--struck)" },
} as const;

const SCORE_LABELS: [keyof Scorecard, string][] = [
  ["genetic_evidence", "Genetic evidence"],
  ["biology_and_mechanism", "Biology & mechanism"],
  ["tractability", "Tractability"],
  ["safety", "Safety"],
  ["clinical_precedent", "Clinical precedent"],
  ["differentiation", "Differentiation"],
];

function firstSentences(text: string, n: number) {
  return (text.match(/[^.!?]+[.!?]+/g) ?? [text]).slice(0, n).join("").trim();
}

/** The gavel strikes the bench once as the verdict lands. */
function Gavel() {
  return (
    <div
      className="gavel"
      aria-hidden="true"
      // On the bench at the left, where nothing else sits: behind the owl it
      // was covered by the verdict stamp, with only a handle tip showing.
      // Pivot on the handle's end: the sprite is 24x24 at 3px, so that is 69,69.
      style={{ position: "absolute", left: 16, top: 168, transformOrigin: "69px 69px", animationDelay: "0.15s" }}
    >
      <PixelGavel px={3} />
    </div>
  );
}

export function Verdict(
  { trial, onReplay, onNew, newLabel = "← Back" }:
  { trial: TrialState; onReplay: () => void; onNew: () => void; newLabel?: string },
) {
  const [pdfState, setPdfState] = useState<"idle" | "busy" | "error">("idle");
  // the gavel lands with the stamp
  useEffect(() => {
    const t = setTimeout(() => play("gavel", { gain: 0.9 }), 260);
    return () => clearTimeout(t);
  }, []);
  const v = trial.verdict;
  if (!v || !trial.case) return null;
  const d = DECISION[v.decision];
  const conf = Math.round(v.confidence * 100);
  const decisive = [...new Set(v.decisive_points.flatMap((p) => p.evidence_ids))].slice(0, 10);

  const download = async () => {
    if (!trial.run || pdfState === "busy") return;
    setPdfState("busy");
    try {
      const { downloadReport } = await import("@/lib/report-pdf"); // the PDF library loads only when needed
      await downloadReport(trial.run);
      setPdfState("idle");
    } catch (e) {
      console.error(e);
      setPdfState("error");
    }
  };

  return (
    <>
      <Hud
        phase="Verdict"
        title={<>{trial.case.target_symbol} <span className="muted">vs</span> {trial.case.disease}</>}
        right={<span>Step 4 of 4</span>}
      />
      <div style={{ height: 744, display: "flex", gap: 24, padding: 24 }}>
        <section aria-label="Ruling" style={{ width: 500, flex: "none", display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ position: "relative", height: 270, background: "var(--panel-2)", border: "4px solid var(--outline)", overflow: "hidden" }}>
            <div className="wall" aria-hidden="true" />
            <Starfield count={18} seed={41} shooting={false} />
            <div className="bob" style={{ position: "absolute", left: 40, top: 24 }}><Sprite who="judge" px={9} /></div>
            <div aria-hidden="true" style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 100, background: "var(--wood)", borderTop: "12px solid var(--wood-hi)" }} />
            {/* after the bench so it strikes in front of it, not behind */}
            <Gavel />
            <div role="status" style={{
              position: "absolute", right: 36, top: 44, padding: "14px 22px", border: `6px solid ${d.color}`, background: "var(--ink)",
              boxShadow: "6px 6px 0 #000", display: "flex", flexDirection: "column", alignItems: "center", gap: 8,
              animation: "slam .45s cubic-bezier(.2,.9,.3,1) .25s both", willChange: "transform, opacity",
            }}>
              <span className="pixel" style={{ fontSize: 40, lineHeight: "44px", color: d.color }}>{d.label}</span>
              <span className="pixel" style={{ fontSize: 8 }}>for a new program</span>
            </div>
            {/* inset from the left to clear the gavel */}
            <div style={{ position: "absolute", left: 104, right: 24, bottom: 20, display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span className="pixel" style={{ fontSize: 10 }}>Confidence</span>
                <span className="pixel" style={{ fontSize: 10, color: "var(--judge)" }}>{conf}%</span>
              </div>
              <div role="meter" aria-label="Confidence" aria-valuenow={conf} aria-valuemin={0} aria-valuemax={100}
                style={{ display: "grid", gridTemplateColumns: "repeat(10, minmax(0, 1fr))", gap: 4 }}>
                {Array.from({ length: 10 }, (_, i) => {
                  const on = i < Math.round(conf / 10);
                  return (
                    <div key={i} className={on ? "cell-in" : undefined}
                      style={{ height: 14, background: on ? "var(--judge)" : "var(--line)", animationDelay: `${0.5 + i * 0.05}s` }} />
                  );
                })}
              </div>
            </div>
          </div>

          <div className="panel pixel-scroll rise" style={{ animationDelay: "0.15s", padding: 16, display: "flex", flexDirection: "column", gap: 8, minHeight: 0 }}>
            <span className="pixel" style={{ fontSize: 10, color: "var(--judge)" }}>The court finds</span>
            <p style={{ margin: 0, fontSize: 23, lineHeight: "23px" }}>{firstSentences(v.rationale, 3)}</p>
          </div>

          {/* Three controls in 500px minus padding: the labels are kept short
              and the padding tight so the row never has to wrap. */}
          <div style={{ display: "flex", gap: 10, marginTop: "auto" }}>
            <button type="button" className="btn btn-ghost" style={{ fontSize: 10, padding: "0 12px" }} onClick={onReplay}>◀ Replay</button>
            <button type="button" className="btn btn-ghost" style={{ fontSize: 10, padding: "0 12px" }} onClick={onNew}>{newLabel}</button>
            <button type="button" className="btn btn-primary" style={{ fontSize: 10, padding: "0 12px", flex: 1, minWidth: 0 }}
              onClick={download} disabled={pdfState === "busy"} aria-live="polite">
              {pdfState === "busy" ? "Preparing…" : pdfState === "error" ? "Retry PDF" : "▼ PDF report"}
            </button>
          </div>
        </section>

        <section aria-label="Scorecard and arguments" style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 16 }}>
          <div className="panel rise" style={{ animationDelay: "0.1s", padding: "16px 20px", display: "flex", flexDirection: "column", gap: 10 }}>
            <span className="pixel" style={{ fontSize: 10, color: "var(--judge)" }}>Scorecard</span>
            {SCORE_LABELS.map(([k, label], row) => {
              const n = v.scorecard[k];
              const fill = n >= 4 ? "var(--verified)" : n === 3 ? "var(--judge)" : "var(--struck)";
              return (
                // the bars stretch to fill the row, so the score sits right beside them
                <div key={k} style={{ display: "grid", gridTemplateColumns: "200px 1fr 52px", alignItems: "center", gap: 14 }}>
                  <span style={{ fontSize: 23 }}>{label}</span>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 6 }} aria-hidden="true">
                    {Array.from({ length: 5 }, (_, i) => (
                      <div key={i} className={i < n ? "cell-in" : undefined}
                        style={{
                          height: 18, border: "3px solid var(--outline)",
                          background: i < n ? fill : "var(--panel-2)",
                          animationDelay: `${0.3 + row * 0.08 + i * 0.05}s`,
                        }} />
                    ))}
                  </div>
                  <span className="pixel" style={{ fontSize: 12, textAlign: "right", color: fill }}>{n}/5</span>
                </div>
              );
            })}
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 16 }}>
            {([["bull", v.strongest_bull_point], ["bear", v.strongest_bear_point]] as const).map(([who, text], i) => (
              <div key={who} className="panel rise" style={{ animationDelay: `${0.5 + i * 0.1}s`, borderColor: `var(--${who})`, padding: 14, display: "flex", gap: 12 }}>
                <div style={{ flex: "none" }}><Sprite who={who} px={3} decorative /></div>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <span className="pixel" style={{ fontSize: 9, color: `var(--${who})` }}>Strongest {who} point</span>
                  <span style={{ fontSize: 20, lineHeight: "20px" }}>{firstSentences(text, 2)}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="pixel-scroll rise" style={{ animationDelay: "0.7s", flex: 1, minHeight: 0, background: "var(--panel)", border: "4px dashed var(--judge)", padding: "14px 18px", display: "flex", flexDirection: "column", gap: 8 }}>
            <span className="pixel" style={{ fontSize: 10, color: "var(--judge)" }}>Grounds for appeal: evidence that would flip this</span>
            {v.what_would_change_my_mind.slice(0, 2).map((x, i) => <span key={i} style={{ fontSize: 20, lineHeight: "20px" }}>▸ {x}</span>)}
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6, marginTop: "auto", paddingTop: 4 }}>
              <span className="pixel muted" style={{ fontSize: 8 }}>Decisive exhibits</span>
              {decisive.map((id) => <span key={id} style={{ fontSize: 19, padding: "0 8px", background: "var(--panel-2)", border: "2px solid var(--line)" }}>{id}</span>)}
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
