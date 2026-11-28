"use client";

import { useState } from "react";
import type { Scorecard, TrialState } from "@/lib/types";
import { Sprite } from "./Sprite";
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

export function Verdict({ trial, onReplay, onNew }: { trial: TrialState; onReplay: () => void; onNew: () => void }) {
  const [pdfState, setPdfState] = useState<"idle" | "busy" | "error">("idle");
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
      <Hud phase="Verdict"
        title={<>{trial.case.target_symbol} <span className="muted">vs</span> {trial.case.disease}</>}
        right={<span>{trial.run?.llm.model ?? ""}{trial.run?.llm.calls != null ? ` · ${trial.run.llm.calls} calls` : ""}</span>} />
      <div style={{ height: 744, display: "flex", gap: 24, padding: 24 }}>
        <section aria-label="Ruling" style={{ width: 500, flex: "none", display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ position: "relative", height: 270, background: "var(--panel-2)", border: "4px solid var(--outline)", overflow: "hidden" }}>
            <div className="wall" aria-hidden="true" />
            <div style={{ position: "absolute", left: 40, top: 24 }}><Sprite who="judge" px={9} /></div>
            <div aria-hidden="true" style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 100, background: "var(--wood)", borderTop: "12px solid var(--wood-hi)" }} />
            <div role="status" style={{
              position: "absolute", right: 36, top: 44, padding: "14px 22px", border: `6px solid ${d.color}`, background: "var(--ink)",
              boxShadow: "6px 6px 0 #000", display: "flex", flexDirection: "column", alignItems: "center", gap: 8,
              animation: "slam .45s cubic-bezier(.2,.9,.3,1) both", willChange: "transform, opacity",
            }}>
              <span className="pixel" style={{ fontSize: 40, lineHeight: "44px", color: d.color }}>{d.label}</span>
              <span className="pixel" style={{ fontSize: 8 }}>for a new program</span>
            </div>
            <div style={{ position: "absolute", left: 24, right: 24, bottom: 20, display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span className="pixel" style={{ fontSize: 10 }}>Confidence</span>
                <span className="pixel" style={{ fontSize: 10, color: "var(--judge)" }}>{conf}%</span>
              </div>
              <div role="meter" aria-label="Confidence" aria-valuenow={conf} aria-valuemin={0} aria-valuemax={100}
                style={{ display: "grid", gridTemplateColumns: "repeat(10, minmax(0, 1fr))", gap: 4 }}>
                {Array.from({ length: 10 }, (_, i) => <div key={i} style={{ height: 14, background: i < Math.round(conf / 10) ? "var(--judge)" : "var(--line)" }} />)}
              </div>
            </div>
          </div>

          <div className="panel pixel-scroll" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 8, minHeight: 0, overflow: "auto" }}>
            <span className="pixel" style={{ fontSize: 10, color: "var(--judge)" }}>The court finds</span>
            <p style={{ margin: 0, fontSize: 23, lineHeight: "23px" }}>{firstSentences(v.rationale, 3)}</p>
          </div>

          <div style={{ display: "flex", gap: 12, marginTop: "auto" }}>
            <button type="button" className="btn btn-ghost" style={{ fontSize: 10 }} onClick={onReplay}>◀ Replay</button>
            <button type="button" className="btn btn-ghost" style={{ fontSize: 10 }} onClick={onNew}>New case</button>
            <button type="button" className="btn btn-primary" style={{ fontSize: 10, flex: 1 }} onClick={download} disabled={pdfState === "busy"} aria-live="polite">
              {pdfState === "busy" ? "Preparing…" : pdfState === "error" ? "Retry PDF" : "▼ PDF report"}
            </button>
          </div>
        </section>

        <section aria-label="Scorecard and arguments" style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 16 }}>
          <div className="panel" style={{ padding: "16px 20px", display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
              <span className="pixel" style={{ fontSize: 10, color: "var(--judge)" }}>Scorecard</span>
              <span className="muted" style={{ fontSize: 20 }}>Scored before deciding, 1 to 5</span>
            </div>
            {SCORE_LABELS.map(([k, label]) => {
              const n = v.scorecard[k];
              const fill = n >= 4 ? "var(--verified)" : n === 3 ? "var(--judge)" : "var(--struck)";
              return (
                <div key={k} style={{ display: "grid", gridTemplateColumns: "220px 1fr 40px", alignItems: "center", gap: 12 }}>
                  <span style={{ fontSize: 23 }}>{label}</span>
                  <div style={{ display: "flex", gap: 6 }} aria-hidden="true">
                    {Array.from({ length: 5 }, (_, i) => <div key={i} style={{ width: 36, height: 18, background: i < n ? fill : "var(--panel-2)", border: "3px solid var(--outline)" }} />)}
                  </div>
                  <span className="pixel" style={{ fontSize: 12, textAlign: "right", color: fill }}>{n}/5</span>
                </div>
              );
            })}
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 16 }}>
            {([["bull", v.strongest_bull_point], ["bear", v.strongest_bear_point]] as const).map(([who, text]) => (
              <div key={who} className="panel" style={{ borderColor: `var(--${who})`, padding: 14, display: "flex", gap: 12 }}>
                <div style={{ flex: "none" }}><Sprite who={who} px={3} decorative /></div>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <span className="pixel" style={{ fontSize: 9, color: `var(--${who})` }}>Strongest {who} point</span>
                  <span style={{ fontSize: 20, lineHeight: "20px" }}>{firstSentences(text, 2)}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="pixel-scroll" style={{ flex: 1, minHeight: 0, overflow: "auto", background: "var(--panel)", border: "4px dashed var(--judge)", padding: "14px 18px", display: "flex", flexDirection: "column", gap: 8 }}>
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
