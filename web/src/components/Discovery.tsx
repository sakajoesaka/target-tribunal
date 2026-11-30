"use client";

import { CATEGORY_COLOR } from "@/lib/cast";
import { INVESTIGATORS, type Category, type InvestigatorKey, type TrialState } from "@/lib/types";
import { Sprite } from "./Sprite";
import { Hud } from "./Stage";

const INFO: Record<InvestigatorKey, { q: string; src: string }> = {
  biologist: { q: "What does it do, and is it safe to touch?", src: "Open Targets: function, essentiality, safety" },
  geneticist: { q: "Do human genes say it causes the disease?", src: "Open Targets + gnomAD" },
  chemist: { q: "Can we actually make a drug for it?", src: "Open Targets tractability + ChEMBL" },
  clinician: { q: "What happened in humans, and what failed?", src: "Open Targets drugs + ClinicalTrials.gov" },
};
const CATS: Category[] = ["biology", "genetics", "chemistry", "clinical", "safety", "attention"];

export function Discovery({ trial, onEnter, onCancel }: { trial: TrialState; onEnter: () => void; onCancel: () => void }) {
  const ready = INVESTIGATORS.every((k) => trial.reports[k]) || !!trial.error;
  const counts = CATS.map((c) => [c, trial.evidence.filter((e) => e.category === c).length] as const);
  const total = trial.evidence.length;

  return (
    <>
      <Hud phase="Discovery phase"
        title={trial.case ? <>{trial.case.target_symbol} <span className="muted">vs</span> {trial.case.disease}</> : "Opening the case file…"}
        right={<span>Step 2 of 4</span>} />
      <div style={{ height: 744, display: "flex", gap: 24, padding: 24 }}>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
            <h1 className="pixel" style={{ margin: 0, fontSize: 16, lineHeight: "26px" }}>
              {ready ? "The investigators have reported" : "The investigators are gathering evidence"}
            </h1>
            <span className="muted" style={{ fontSize: 22 }}>Each expert only sees evidence from their own field</span>
          </div>
          <div style={{ flex: 1, display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 16 }}>
            {INVESTIGATORS.map((k, idx) => {
              const report = trial.reports[k];
              const working = trial.investigating.includes(k);
              const status = report ? "Report filed" : working ? "Working" : trial.case ? "Waiting" : "Fetching data";
              const filled = report ? 10 : working ? 6 : 0;
              return (
                <article key={k} className="panel" style={{ borderColor: working ? "var(--judge)" : "var(--panel-2)", padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
                  <div style={{ display: "flex", gap: 16, alignItems: "flex-end" }}>
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                      <div style={{ position: "relative" }}>
                        <div className={working ? "busy" : "idle"} style={{ animationDelay: working ? undefined : `${-idx * 0.8}s` }}>
                          <Sprite who={k} px={5} />
                        </div>
                        {working && <div className="thought" aria-hidden="true"><span /><span /><span /></div>}
                      </div>
                      <div aria-hidden="true" style={{ width: 112, height: 20, background: "var(--wood)", borderTop: "6px solid var(--wood-hi)" }} />
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 6, flex: 1, minWidth: 0 }}>
                      <span className="pixel" style={{ fontSize: 12, color: "var(--witness)" }}>{k}</span>
                      <span style={{ fontSize: 22, lineHeight: "22px" }}>{INFO[k].q}</span>
                      <span className="muted" style={{ fontSize: 18 }}>{INFO[k].src}</span>
                    </div>
                  </div>
                  <div role="progressbar" aria-label={`${k} progress`} aria-valuenow={filled * 10} aria-valuemin={0} aria-valuemax={100}
                    style={{ display: "grid", gridTemplateColumns: "repeat(10, minmax(0, 1fr))", gap: 4 }}>
                    {Array.from({ length: 10 }, (_, i) => (
                      <div key={i} style={{ height: 14, background: i < filled ? (report ? "var(--verified)" : "var(--judge)") : "var(--panel-2)" }} />
                    ))}
                  </div>
                  <div style={{ flex: 1, minHeight: 0, overflow: "hidden", borderLeft: "4px solid var(--panel-2)", paddingLeft: 12 }}>
                    {report ? (
                      <span style={{ fontSize: 20, lineHeight: "21px", display: "-webkit-box", WebkitLineClamp: 4, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                        <span className="pixel" style={{ fontSize: 8, color: "var(--witness)" }}>Key finding </span>
                        {report.findings[0]?.statement ?? report.summary}
                      </span>
                    ) : (
                      <span className="muted" style={{ fontSize: 20 }}>{working ? "Reading the evidence…" : "Waiting for their turn"}</span>
                    )}
                  </div>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <span style={{ fontSize: 22 }}>{report ? `${report.findings.length} findings` : "…"}</span>
                    <span className="pixel" style={{ fontSize: 10, color: "var(--ink)", background: report ? "var(--verified)" : working ? "var(--judge)" : "var(--muted)", padding: "5px 8px" }}>{status}</span>
                  </div>
                </article>
              );
            })}
          </div>
        </div>

        <aside aria-label="Case log" style={{ width: 460, flex: "none", display: "flex", flexDirection: "column", gap: 16 }}>
          <div aria-live="polite" style={{ flex: 1, background: "var(--ink-deep)", border: "4px solid var(--line)", padding: 16, display: "flex", flexDirection: "column", gap: 6, overflow: "hidden", justifyContent: "flex-end" }}>
            <span className="pixel" style={{ fontSize: 10, color: "var(--verified)", marginBottom: "auto" }}>Case log</span>
            {trial.logs.slice(-14).map((l, i) => (
              <span key={i} style={{ fontSize: 21, lineHeight: "22px", color: l.includes("report filed") || l.includes("exhibits") ? "var(--verified)" : "var(--muted)" }}>&gt; {l.replace(/^[•→\s]+/, "")}</span>
            ))}
            {!ready && <span style={{ fontSize: 21, color: "var(--verified)" }}>&gt; working <span className="blink">█</span></span>}
            {trial.error && <span role="alert" style={{ fontSize: 21, color: "var(--struck)" }}>&gt; ERROR: {trial.error}</span>}
          </div>
          <div className="panel" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
              <span className="pixel" style={{ fontSize: 10, color: "var(--judge)" }}>Exhibits in evidence</span>
              <span className="pixel" style={{ fontSize: 20, color: "var(--judge)" }}>{total}</span>
            </div>
            <div style={{ display: "flex", height: 16, border: "3px solid var(--outline)", background: "var(--panel-2)" }}>
              {total > 0 && counts.map(([c, n]) => <div key={c} style={{ width: `${(n / total) * 100}%`, background: CATEGORY_COLOR[c] }} />)}
            </div>
            <div className="muted" style={{ display: "flex", flexWrap: "wrap", gap: "4px 14px", fontSize: 19 }}>
              {counts.filter(([, n]) => n > 0).map(([c, n]) => <span key={c}>{c} {n}</span>)}
            </div>
            <div style={{ display: "flex", gap: 10 }}>
              <button type="button" className="btn btn-ghost" onClick={onCancel}>◀ Back</button>
              <button type="button" className={`btn btn-primary${ready && !trial.error ? " pulse" : ""}`} onClick={onEnter} disabled={!ready || !!trial.error} style={{ flex: 1 }}>
                Enter courtroom ▶
              </button>
            </div>
          </div>
        </aside>
      </div>
    </>
  );
}
