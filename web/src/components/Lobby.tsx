"use client";

import { useState, useSyncExternalStore } from "react";
import { ago, forget, serverSnapshot, snapshot, subscribe } from "@/lib/history";
import { MODE, ROLE_SHORT, type ModeId } from "@/lib/modes";
import type { TrialRequest } from "@/lib/stream";
import { CAST } from "@/lib/cast";
import { Sprite } from "./Sprite";
import { Starfield } from "./Starfield";
import { Hud } from "./Stage";

const DECISION_COLOR = {
  pursue: "var(--verified)",
  watch: "var(--judge)",
  kill: "var(--struck)",
} as const;

interface Props {
  mode: ModeId;
  health: { live: boolean; accessCodeRequired: boolean; model?: string } | null;
  error?: string;
  onStart: (req: TrialRequest) => void;
  onDocket: (disease: string) => void;
  onRecording: (path: string) => void;
  onReplay: (id: string) => void;
  onHelp: () => void;
  onBack: () => void;
}

/**
 * The reception desk for one mode: what is about to happen, the case form, the
 * recorded trial if this mode has one, who is in the room, and the trials this
 * device has already run. Nothing here spends AI quota.
 */
export function Lobby({ mode, health, error, onStart, onDocket, onRecording, onReplay, onHelp, onBack }: Props) {
  const m = MODE[mode];
  const live = health?.live ?? false;
  const neglected = mode === "neglected";

  const [target, setTarget] = useState("CETP");
  const [disease, setDisease] = useState(neglected ? "Parkinson disease" : "coronary artery disease");
  const [rounds, setRounds] = useState(2);
  const [code, setCode] = useState("");

  // From the history store, so forgetting an entry re-renders without an effect.
  // It is empty during server rendering and on the first client paint, which is
  // correct: localStorage does not exist yet.
  const history = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const mine = history.filter((h) => h.mode === mode);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (neglected) return onDocket(disease.trim() || "Parkinson disease");
    onStart({ target: target.trim(), disease: disease.trim() || undefined, rounds, accessCode: code || undefined });
  };

  return (
    <div style={{ height: 800, display: "flex", flexDirection: "column", position: "relative" }}>
      <Starfield count={70} seed={2} />
      <Hud
        phase="Reception"
        title={m.title.toUpperCase()}
        right={
          <button type="button" className="chip" onClick={onHelp} style={{ fontSize: 18 }}>
            ? How it works
          </button>
        }
      />

      <div style={{ position: "relative", flex: 1, minHeight: 0, display: "flex", flexDirection: "column", gap: 16, padding: 20 }}>
        <div style={{ display: "flex", gap: 16, flex: 1, minHeight: 0 }}>
          {/* ---------------------------------------------- file a case --- */}
          <div className="pixel-scroll" style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 14 }}>
            <section className="panel" style={{ padding: "12px 16px", display: "flex", flexDirection: "column", gap: 8, flex: "none" }}>
              <h2 className="pixel" style={{ margin: 0, fontSize: 11, color: "var(--judge)" }}>Before you start</h2>
              <ol style={{ margin: 0, paddingLeft: 24, display: "flex", flexDirection: "column", gap: 2 }}>
                {m.steps.map((s) => (
                  <li key={s} style={{ fontSize: 19, lineHeight: "21px" }}>{s}</li>
                ))}
              </ol>
            </section>

            <form onSubmit={submit} className="panel" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 10, flex: "none" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14 }}>
                <h2 className="pixel" style={{ margin: 0, fontSize: 12 }}>File a case</h2>
                {m.recording && (
                  <button type="button" className="btn btn-ghost" onClick={() => onRecording(m.recording!.path)}
                    style={{ whiteSpace: "nowrap" }}>
                    ▶ {m.recording.label}
                  </button>
                )}
              </div>
              {m.recording && (
                <span className="muted" style={{ fontSize: 19, lineHeight: "20px", marginTop: -4 }}>
                  {m.recording.note}
                </span>
              )}
              <div style={{ display: "grid", gap: 14, gridTemplateColumns: neglected ? "1fr" : "1fr 1fr" }}>
                {!neglected && (
                  <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    <span className="pixel" style={{ fontSize: 10, color: "var(--bull)" }}>Target gene</span>
                    <input className="field" value={target} onChange={(e) => setTarget(e.target.value)}
                      required maxLength={30} pattern="[A-Za-z0-9\-]+" spellCheck={false} />
                    <span className="muted" style={{ fontSize: 19 }}>Gene symbol, e.g. PCSK9, CETP, BACE1</span>
                  </label>
                )}
                <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <span className="pixel" style={{ fontSize: 10, color: "var(--bear)" }}>Disease</span>
                  <input className="field" value={disease} onChange={(e) => setDisease(e.target.value)}
                    maxLength={120} required={neglected} />
                  <span className="muted" style={{ fontSize: 19 }}>
                    {neglected ? "Needs human genetics, e.g. type 2 diabetes mellitus" : "Blank = the target's top disease"}
                  </span>
                </label>
              </div>

              <div style={{ display: "flex", alignItems: "flex-end", gap: 16, flexWrap: "wrap" }}>
                {!neglected && (
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <span className="pixel muted" style={{ fontSize: 10 }}>Rounds</span>
                    <div role="radiogroup" aria-label="Debate rounds" style={{ display: "flex", gap: 8 }}>
                      {[1, 2, 3].map((n) => (
                        <button key={n} type="button" role="radio" aria-checked={rounds === n}
                          className="pill pixel" onClick={() => setRounds(n)}>{n}</button>
                      ))}
                    </div>
                    <span className="muted" style={{ fontSize: 20 }}>
                      {4 + 2 * rounds + 1} AI calls, about {rounds + 1} min
                    </span>
                  </div>
                )}
                {neglected && (
                  <span className="muted" style={{ fontSize: 20 }}>
                    The screen itself makes no AI calls: it is database arithmetic.
                  </span>
                )}
                {health?.accessCodeRequired && !neglected && (
                  <label style={{ display: "flex", flexDirection: "column", gap: 6, width: 200 }}>
                    <span className="pixel" style={{ fontSize: 10, color: "var(--judge)" }}>Access code</span>
                    <input className="field" type="password" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" />
                  </label>
                )}
              </div>

              {error && <div className="error-box" role="alert">{error}</div>}
              {health && !live && !neglected && (
                <div className="error-box" role="status" style={{ borderColor: "var(--line)", background: "var(--ink)" }}>
                  Live trials are offline right now. The recorded trial below and anything in your history still work.
                </div>
              )}

              <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
                <button type="button" className="btn btn-ghost" onClick={onBack}>← All modes</button>
                <button type="submit" className="btn btn-primary" disabled={!live && !neglected}
                  style={{ flex: 1, fontSize: 14, minHeight: 56 }}>
                  {neglected ? "Open the docket" : "Begin trial"} <span className="blink">▶</span>
                </button>
              </div>

            </form>

          </div>

          {/* ------------------------------------------- past courtrooms --- */}
          <section className="panel pile" aria-label="Your past courtrooms" style={{ width: 430, flex: "none" }}>
            <header className="pile-head">
              <span className="pixel" style={{ fontSize: 11, color: "var(--judge)" }}>Your past courtrooms</span>
              <span className="pixel muted" style={{ fontSize: 10 }}>{mine.length}</span>
            </header>
            <p className="muted pile-blurb">
              Kept on this device only — no account, and they do not follow you to another browser. Replaying one
              costs nothing.
            </p>
            <div className="pile-list pixel-scroll">
              {mine.length === 0 && (
                <p className="muted" style={{ fontSize: 19, padding: 12, lineHeight: "22px" }}>
                  Nothing yet. Every trial you finish in this mode is saved here, in full, and can be replayed
                  line by line.
                </p>
              )}
              {mine.map((h) => (
                <article key={h.id} className="target-card">
                  <button type="button" className="target-head" onClick={() => onReplay(h.id)}
                    aria-label={`Replay ${h.target} versus ${h.disease}`}>
                    <span className="pixel target-sym" style={{ color: DECISION_COLOR[h.decision] }}>{h.target}</span>
                    <span className="pixel" style={{ fontSize: 9, marginLeft: "auto", color: "var(--ink)", background: DECISION_COLOR[h.decision], padding: "4px 6px" }}>
                      {h.decision}
                    </span>
                    <span className="pixel target-score">{Math.round(h.confidence * 100)}%</span>
                  </button>
                  <div className="target-meta muted">
                    {h.disease}
                    <br />
                    {ago(h.at)} · {h.rounds} round{h.rounds === 1 ? "" : "s"} · {h.exhibits} exhibits
                    <button type="button" onClick={() => forget(h.id)}
                      aria-label={`Forget ${h.target}`}
                      style={{ float: "right", background: "none", border: "none", color: "var(--muted)", cursor: "pointer", fontSize: 19, padding: 0 }}>
                      ✕
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        </div>

        {/* ------------------------------------------------- the lineup --- */}
        <section className="panel" aria-label="Who is in the room" style={{ padding: "10px 16px 12px", flex: "none" }}>
          <span className="pixel" style={{ fontSize: 10, color: "var(--witness)" }}>Who is in the room</span>
          <div style={{ marginTop: 10, display: "grid", gridTemplateColumns: `repeat(${m.cast.length}, minmax(0, 1fr))`, gap: 12 }}>
            {m.cast.map((who) => (
              <div key={who} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4, minWidth: 0 }}>
                <Sprite who={who} px={3} />
                <span className="pixel" style={{ fontSize: 9, color: CAST[who].color, textAlign: "center" }}>{CAST[who].name}</span>
                <span className="muted" style={{ fontSize: 16, lineHeight: "17px", textAlign: "center" }}>
                  {ROLE_SHORT[who]}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
