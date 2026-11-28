"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Starfield } from "./Starfield";

const H = 800; // logical stage height; everything is laid out in these units
const MIN_W = 1280;
const MAX_W = 1680; // up to ~2.1:1 ultrawide; wider screens get starfield at the sides

/**
 * The game screen. Its logical height is fixed at 800 and its width follows the
 * window's aspect ratio (1280–1680), so it fills most screens edge to edge
 * instead of letterboxing. Scaled with one GPU transform.
 */
export function Stage({ children }: { children: ReactNode }) {
  const [box, setBox] = useState({ w: MIN_W, scale: 1 });
  useEffect(() => {
    const fit = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const w = Math.round(Math.min(MAX_W, Math.max(MIN_W, (H * vw) / vh)));
      setBox({ w, scale: Math.min(vw / w, vh / H) });
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  return (
    <div className="viewport">
      <Starfield count={90} seed={7} />
      <div className="stage" style={{ width: box.w, transform: `scale(${box.scale})` }}>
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
