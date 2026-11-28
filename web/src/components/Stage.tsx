"use client";

import { useEffect, useState, type ReactNode } from "react";

/** Renders a fixed 1280x800 game screen scaled to fit the window (one GPU transform). */
export function Stage({ children }: { children: ReactNode }) {
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const fit = () => setScale(Math.min(window.innerWidth / 1280, window.innerHeight / 800));
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  return (
    <div className="viewport">
      <div className="stage" style={{ transform: `scale(${scale})` }}>
        {children}
      </div>
    </div>
  );
}

export function Hud({ phase, title, right }: { phase: string; title: ReactNode; right?: ReactNode }) {
  return (
    <header className="hud">
      <div className="hud-left">
        <span className="pixel" style={{ fontSize: 12, color: "var(--judge)" }}>Target Tribunal</span>
        <span className="pixel" style={{ fontSize: 10, color: "var(--witness)" }}>{phase}</span>
      </div>
      <div className="pixel" style={{ fontSize: 12 }}>{title}</div>
      <div className="pixel muted" style={{ fontSize: 10, display: "flex", gap: 20 }}>{right}</div>
    </header>
  );
}
