"use client";

import { useState } from "react";
import type { TrialRequest } from "@/lib/stream";
import { Sprite } from "./Sprite";

const MODES = [
  { id: "target", title: "Target on trial", desc: "A gene + a disease. Should we start a program?", ready: true },
  { id: "repurpose", title: "Repurpose a drug", desc: "An approved drug. What else could it treat?", ready: false },
  { id: "neglected", title: "Neglected targets", desc: "A disease area. Strong genetics, few programs.", ready: false },
  { id: "postmortem", title: "Trial post-mortem", desc: "A failed trial. Why did it fail?", ready: false },
];

interface Props {
  health: { live: boolean; accessCodeRequired: boolean; model?: string } | null;
  error?: string;
  busy: boolean;
  onStart: (req: TrialRequest) => void;
  onDemo: () => void;
}

export function Intake({ health, error, busy, onStart, onDemo }: Props) {
  const [target, setTarget] = useState("CETP");
  const [disease, setDisease] = useState("coronary artery disease");
  const [rounds, setRounds] = useState(2);
  const [code, setCode] = useState("");
  const live = health?.live ?? false;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    onStart({ target: target.trim(), disease: disease.trim() || undefined, rounds, accessCode: code || undefined });
  };

  return (
    <div style={{ height: 800, display: "flex", flexDirection: "column", alignItems: "center", paddingTop: 36, position: "relative" }}>
      {[[120, 60, 4], [260, 150, 4], [1080, 80, 4], [1180, 190, 4], [980, 40, 8]].map(([l, t, s], i) => (
        <span key={i} aria-hidden="true" style={{ position: "absolute", left: l, top: t, width: s, height: s, background: i === 4 ? "var(--text)" : "var(--line)" }} />
      ))}
      <h1 className="pixel" style={{ margin: 0, fontSize: 40, lineHeight: "52px", color: "var(--judge)", textShadow: "4px 4px 0 var(--wood)" }}>
        Target Tribunal
      </h1>
      <p className="muted" style={{ margin: "10px 0 0", fontSize: 28 }}>A courtroom for drug targets. Real evidence, real arguments, one verdict.</p>

      <form onSubmit={submit} className="panel" style={{ marginTop: 24, width: 960, boxShadow: "8px 8px 0 #000", padding: 24, display: "flex", flexDirection: "column", gap: 18 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <h2 className="pixel" style={{ margin: 0, fontSize: 14 }}>File a case</h2>
          <button type="button" className="btn btn-ghost" onClick={onDemo}>▶ Watch a recorded trial: PCSK9</button>
        </div>

        <div role="radiogroup" aria-label="Case type" style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 12 }}>
          {MODES.map((m) => (
            <button key={m.id} type="button" role="radio" aria-checked={m.id === "target"} disabled={!m.ready} className="mode">
              <span style={{ display: "flex", justifyContent: "space-between", gap: 6 }}>
                <span className="pixel" style={{ fontSize: 10, lineHeight: "14px", color: m.ready ? "var(--judge)" : "var(--text)" }}>{m.title}</span>
                {!m.ready && <span className="pixel" style={{ fontSize: 8, color: "var(--ink)", background: "var(--muted)", padding: "3px 5px", height: "fit-content" }}>Soon</span>}
              </span>
              <span className="muted" style={{ fontSize: 20, lineHeight: "20px" }}>{m.desc}</span>
            </button>
          ))}
        </div>

        <div style={{ display: "grid", gridTemplateColumns: health?.accessCodeRequired ? "1fr 1fr 220px" : "1fr 1fr", gap: 16 }}>
          <label style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <span className="pixel" style={{ fontSize: 10, color: "var(--bull)" }}>Target gene</span>
            <input className="field" value={target} onChange={(e) => setTarget(e.target.value)} required maxLength={30} pattern="[A-Za-z0-9\-]+" spellCheck={false} />
            <span className="muted" style={{ fontSize: 20 }}>Gene symbol, e.g. PCSK9, CETP, BACE1</span>
          </label>
          <label style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <span className="pixel" style={{ fontSize: 10, color: "var(--bear)" }}>Disease</span>
            <input className="field" value={disease} onChange={(e) => setDisease(e.target.value)} maxLength={120} />
            <span className="muted" style={{ fontSize: 20 }}>Blank = the target&apos;s top disease</span>
          </label>
          {health?.accessCodeRequired && (
            <label style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <span className="pixel" style={{ fontSize: 10, color: "var(--judge)" }}>Access code</span>
              <input className="field" type="password" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" />
              <span className="muted" style={{ fontSize: 20 }}>Live trials use AI quota</span>
            </label>
          )}
        </div>

        {error && <div className="error-box" role="alert">{error}</div>}
        {health && !live && (
          <div className="error-box" role="status" style={{ borderColor: "var(--line)", background: "var(--ink)" }}>
            Live trials are offline right now, but the recorded PCSK9 trial works.
          </div>
        )}

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <span className="pixel muted" style={{ fontSize: 10 }}>Debate rounds</span>
            <div role="radiogroup" aria-label="Debate rounds" style={{ display: "flex", gap: 8 }}>
              {[1, 2, 3].map((n) => (
                <button key={n} type="button" role="radio" aria-checked={rounds === n} className="pill pixel" onClick={() => setRounds(n)}>{n}</button>
              ))}
            </div>
            <span className="muted" style={{ fontSize: 22 }}>{4 + 2 * rounds + 1} AI calls, about {rounds + 1} min</span>
          </div>
          <button type="submit" className="btn btn-primary" disabled={busy || !live} style={{ fontSize: 14, minHeight: 56 }}>
            Begin trial <span className="blink">▶</span>
          </button>
        </div>
      </form>

      <div style={{ marginTop: 26, display: "flex", alignItems: "flex-end", gap: 28 }}>
        {([["bull", 5, "var(--bull)"], ["biologist", 4], ["geneticist", 4], ["judge", 6, "var(--judge)"], ["chemist", 4], ["clinician", 4], ["bear", 5, "var(--bear)"]] as const).map(([who, px, color]) => (
          <div key={who} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
            <Sprite who={who} px={px} decorative />
            <span className="pixel" style={{ fontSize: 8, color: color ?? "var(--muted)" }}>{who}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
