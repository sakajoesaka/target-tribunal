"use client";

import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { initAudio, isMuted, onMuteChange, setMuted } from "@/lib/audio";
import { Starfield } from "./Starfield";

const H = 800; // logical stage height; everything is laid out in these units
const MIN_W = 1280;
const MAX_W = 1680; // up to ~2.1:1 ultrawide; wider screens get starfield at the sides

/**
 * Below this scale the courtroom is legible but not readable: dialogue is set
 * at 19 logical px, so 0.58 is where it lands near 11px on screen. Measured on
 * real devices, an iPhone 15 scales to 0.31 in portrait and 0.49 in landscape,
 * while a 1024x768 laptop still reaches 0.80. Phones get a notice rather than
 * 6px text — with a way through it, since it is a warning and not a lockout.
 */
const MIN_SCALE = 0.58;

/**
 * The game screen. Its logical height is fixed at 800 and its width follows the
 * window's aspect ratio (1280–1680), so it fills most screens edge to edge
 * instead of letterboxing. Scaled with one GPU transform.
 */
export function Stage({ children }: { children: ReactNode }) {
  // `measured` stays false until the first fit, so a desktop never flashes the
  // small-screen notice during hydration.
  const [box, setBox] = useState({ w: MIN_W, scale: 1, measured: false });
  const [anyway, setAnyway] = useState(false);
  useEffect(() => {
    const fit = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const w = Math.round(Math.min(MAX_W, Math.max(MIN_W, (H * vw) / vh)));
      setBox({ w, scale: Math.min(vw / w, vh / H), measured: true });
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  if (box.measured && box.scale < MIN_SCALE && !anyway) {
    return <TooSmall onContinue={() => setAnyway(true)} />;
  }
  return (
    // audio can only start from a user gesture, so arm it on the first click
    <div className="viewport" onPointerDown={() => initAudio()}>
      <Starfield count={90} seed={7} />
      <div className="stage" style={{ width: box.w, transform: `scale(${box.scale})` }}>
        {children}
      </div>
    </div>
  );
}

/** Shown on phones: the courtroom is one fixed-size scene and cannot shrink. */
function TooSmall({ onContinue }: { onContinue: () => void }) {
  return (
    <div className="viewport too-small">
      <Starfield count={60} seed={11} />
      <div className="panel too-small-card">
        <p className="pixel" style={{ fontSize: 13, color: "var(--judge)", margin: 0 }}>
          Target Tribunal
        </p>
        <h1 style={{ fontSize: 20, lineHeight: 1.3, margin: 0 }}>Best on a computer</h1>
        <p style={{ margin: 0, color: "var(--muted)", fontSize: 15, lineHeight: 1.5 }}>
          The courtroom is a single fixed-size scene, so on a phone screen everything —
          including the dialogue — shrinks to about a sixth of its intended size. It is
          built for a desktop or laptop browser.
        </p>
        <p style={{ margin: 0, color: "var(--muted)", fontSize: 15, lineHeight: 1.5 }}>
          Open the same link on a computer and the trial runs in full.
        </p>
        <button type="button" className="btn" onClick={onContinue}>
          Show it anyway
        </button>
      </div>
    </div>
  );
}

/** Pixel speaker, drawn on a 16-unit grid so it stays blocky like the sprites. */
function SpeakerIcon({ muted }: { muted: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 16 16" aria-hidden="true" shapeRendering="crispEdges" style={{ display: "block" }}>
      <path d="M2 6h3v4H2z" fill="currentColor" />
      <path d="M5 6l4-4v12L5 10z" fill="currentColor" />
      {muted ? (
        <path d="M10 4l5 7" stroke="currentColor" strokeWidth="2" fill="none" />
      ) : (
        <>
          <path d="M11 6h1v4h-1z" fill="currentColor" />
          <path d="M13 4h1v8h-1z" fill="currentColor" />
        </>
      )}
    </svg>
  );
}

/** Sound on/off, remembered between visits. */
function MuteButton() {
  // external store, so it stays correct across SSR and remounts
  const m = useSyncExternalStore(onMuteChange, isMuted, () => false);
  return (
    <button
      type="button"
      onClick={() => { initAudio(); setMuted(!isMuted()); }}
      aria-pressed={m}
      aria-label={m ? "Turn sound on" : "Turn sound off"}
      title={m ? "Sound off" : "Sound on"}
      style={{
        background: "none", border: "none", cursor: "pointer", padding: 4, display: "flex",
        color: m ? "var(--line)" : "var(--judge)",
      }}
    >
      <SpeakerIcon muted={m} />
    </button>
  );
}

export function Hud({ phase, title, right }: { phase: string; title: ReactNode; right?: ReactNode }) {
  return (
    <header className="hud">
      <div className="hud-left">
        <span className="pixel" style={{ fontSize: 10, color: "var(--witness)" }}>{phase}</span>
      </div>
      <div className="pixel" style={{ fontSize: 12 }}>{title}</div>
      <div className="pixel muted" style={{ fontSize: 10, display: "flex", gap: 16, alignItems: "center" }}>
        {right}
        <MuteButton />
      </div>
    </header>
  );
}
