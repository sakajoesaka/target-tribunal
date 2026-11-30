"use client";

import { useSyncExternalStore } from "react";
import { ago, serverSnapshot, snapshot, subscribe } from "@/lib/history";
import { MODES, type ModeId } from "@/lib/modes";
import { Starfield } from "./Starfield";

interface Props {
  health: { live: boolean; accessCodeRequired: boolean; model?: string } | null;
  onOpen: (mode: ModeId) => void;
  onHelp: () => void;
  onReplay: (id: string) => void;
}

/**
 * The front door: pick a case type. Everything a mode needs — its form, its
 * recorded trial, its cast and your past trials in it — lives in its lobby, so
 * nobody files a case before seeing what the mode does.
 */
export function Intake({ health, onOpen, onHelp, onReplay }: Props) {
  const recent = useSyncExternalStore(subscribe, snapshot, serverSnapshot)[0];

  return (
    <div style={{ height: 800, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", position: "relative" }}>
      <Starfield count={80} seed={3} />
      <h1 className="pixel" style={{ position: "relative", margin: 0, fontSize: 40, lineHeight: "52px", color: "var(--judge)", textShadow: "4px 4px 0 var(--wood)" }}>
        Target Tribunal
      </h1>
      <p className="muted" style={{ position: "relative", margin: "10px 0 0", fontSize: 28 }}>
        A courtroom for drug targets. Real evidence, real arguments, one verdict.
      </p>

      <div className="panel" style={{ position: "relative", marginTop: 28, width: 1000, boxShadow: "8px 8px 0 #000", padding: 24, display: "flex", flexDirection: "column", gap: 18 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <h2 className="pixel" style={{ margin: 0, fontSize: 14 }}>Choose a case type</h2>
          <button type="button" className="btn btn-ghost" onClick={onHelp}>? How it works</button>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 14 }}>
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              className="mode"
              // A locked mode still answers the question it raises: it opens the
              // help page, which says what it would do and why it is not here yet.
              onClick={() => (m.ready ? onOpen(m.id) : onHelp())}
              style={{ minHeight: 132, opacity: m.ready ? 1 : 0.72 }}
            >
              <span className="pixel" style={{ fontSize: 12, lineHeight: "16px", color: m.ready ? "var(--judge)" : "var(--text)" }}>
                {m.title}
              </span>
              <span className="muted" style={{ fontSize: 20, lineHeight: "22px" }}>{m.desc}</span>
              <span className="pixel" style={{
                marginTop: "auto", alignSelf: "flex-start", whiteSpace: "nowrap", fontSize: 8,
                color: "var(--ink)", background: m.ready ? "var(--verified)" : "var(--muted)", padding: "4px 6px",
              }}>
                {m.ready ? "Enter ▶" : "Locked — why?"}
              </span>
            </button>
          ))}
        </div>

        {recent && (
          <div style={{ display: "flex", alignItems: "center", gap: 14, borderTop: "4px solid var(--panel-2)", paddingTop: 16 }}>
            <span className="muted" style={{ fontSize: 20, flex: 1, minWidth: 0 }}>
              Last trial on this device: <strong style={{ color: "var(--text)" }}>{recent.target}</strong> vs{" "}
              {recent.disease} — {recent.decision}, {ago(recent.at)}.
            </span>
            <button type="button" className="btn btn-ghost" onClick={() => onReplay(recent.id)}>Replay it ▶</button>
          </div>
        )}

        {health && !health.live && (
          <div className="error-box" role="status" style={{ borderColor: "var(--line)", background: "var(--ink)" }}>
            Live trials are offline right now. The recorded trial, the neglect screen and anything in your history
            still work.
          </div>
        )}
      </div>
    </div>
  );
}
