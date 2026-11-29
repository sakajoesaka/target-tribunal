"use client";

import { memo, useEffect, useMemo, useRef, useState } from "react";
import { meterAt, waitingOn, type Beat } from "@/lib/beats";
import { play } from "@/lib/audio";
import { CAST, CATEGORY_COLOR, VOICE, type Who } from "@/lib/cast";
import type { TrialState } from "@/lib/types";
import { Sprite } from "./Sprite";
import { Starfield } from "./Starfield";
import { Hud } from "./Stage";

/** Shows how long the court has been waiting on an agent. */
function Waiting({ label }: { label: string }) {
  const [secs, setSecs] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setSecs((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <span className="pixel muted" style={{ fontSize: 9, maxWidth: 250 }}>
      {label}<span className="blink">…</span>{secs > 1 ? ` ${secs}s` : ""}
    </span>
  );
}

const STAMP_COLOR = {
  verified: "var(--verified)",
  uncited: "var(--muted)",
  struck: "var(--struck)",
  concession: "var(--judge)",
  gavel: "var(--judge)",
} as const;

const CPS = 60; // typewriter speed, characters per second
const BLIP_MS = 68; // minimum gap between dialogue blips

interface Props {
  trial: TrialState;
  beats: Beat[];
  step: number;
  setStep: (n: number) => void;
  onVerdict: () => void;
}

export function Courtroom({ trial, beats, step, setStep, onVerdict }: Props) {
  const beat = beats[Math.min(step, beats.length - 1)];
  const [typed, setTyped] = useState(0); // characters revealed
  const [focus, setFocus] = useState<string | null>(null);
  const [autoplay, setAutoplay] = useState(false);
  const reduced = useRef(false);

  const atEnd = step >= beats.length - 1;
  const typing = !!beat && typed < beat.text.length;
  const canFinish = atEnd && !!trial.verdict;
  const waiting = atEnd && !trial.verdict ? (trial.error ? null : waitingOn(trial)) : null;

  useEffect(() => {
    reduced.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }, []);

  // Typewriter: reveal the current line with requestAnimationFrame.
  useEffect(() => {
    if (!beat) return;
    if (reduced.current) {
      setTyped(beat.text.length);
      return;
    }
    setTyped(0);
    let raf = 0;
    let shown = 0;
    let lastBlip = 0;
    const rate = VOICE[beat.who] ?? 1;
    const start = performance.now();
    const tick = (now: number) => {
      const n = Math.min(beat.text.length, Math.floor(((now - start) / 1000) * CPS));
      // Never move backwards: a skip (typed = full length) must not be undone by the next frame.
      setTyped((prev) => (n > prev ? n : prev));
      if (n > shown) {
        const ch = beat.text[n - 1];
        if (now - lastBlip >= BLIP_MS && ch && ch.trim()) {
          lastBlip = now;
          play("blip", { rate: rate * (0.97 + Math.random() * 0.06), gain: 0.5 });
        }
        shown = n;
      }
      if (n < beat.text.length) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [beat]);

  const next = () => {
    if (typing) return setTyped(beat.text.length);
    if (!atEnd) {
      setFocus(null);
      setStep(step + 1);
    } else if (canFinish) onVerdict();
  };
  const back = () => {
    if (step > 0) {
      setFocus(null);
      setStep(step - 1);
    }
  };

  // Keyboard: → / Enter / Space advance, ← goes back (ignored while typing in a field).
  const nextRef = useRef(next);
  const backRef = useRef(back);
  useEffect(() => {
    nextRef.current = next;
    backRef.current = back;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest("input, textarea")) return;
      // Enter/Space on a focused button or link should activate that control, not advance.
      const onControl = !!el.closest("button, a");
      if (e.key === "ArrowRight" || (!onControl && (e.key === "Enter" || e.key === " "))) {
        e.preventDefault();
        nextRef.current();
      } else if (e.key === "ArrowLeft") backRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Autoplay: advance 1.8s after a line finishes typing.
  useEffect(() => {
    if (!autoplay || typing || (atEnd && !canFinish)) return;
    const t = setTimeout(() => nextRef.current(), 1800);
    return () => clearTimeout(t);
  }, [autoplay, typing, atEnd, canFinish, step]);

  // Stable across typewriter frames, so the memoised Locker doesn't re-render while text types.
  const hot = useMemo(() => new Set([...(beat?.cites ?? []), ...(focus ? [focus] : [])]), [beat, focus]);

  if (!beat || !trial.case) return null;
  const bull = meterAt(beats, step);
  const sp = CAST[beat.who];

  return (
    <>
      <Hud
        phase={trial.mode === "demo" ? "Recorded trial" : "Live trial"}
        title={<>{trial.case.target_symbol} <span className="muted">vs</span> {trial.case.disease}</>}
        right={<><span>{beat.phase}</span><span>Exhibits {trial.evidence.length}</span></>}
      />

      <div className="meter-row">
        <span className="pixel" style={{ width: 112, fontSize: 10, color: "var(--bull)" }}>Bull {bull}</span>
        <div className="meter" role="meter" aria-label="Credibility balance, Bull share" aria-valuenow={bull} aria-valuemin={0} aria-valuemax={100}>
          <div className="meter-fill" style={{ transform: `scaleX(${bull / 100})` }} />
          <div className="meter-mark" style={{ transform: `translateX(${bull}%)` }}><div /></div>
          <div className="meter-mid" />
        </div>
        <span className="pixel" style={{ width: 112, textAlign: "right", fontSize: 10, color: "var(--bear)" }}>{100 - bull} Bear</span>
      </div>

      <div style={{ display: "flex", height: 700 }}>
        <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
          <Scene speaker={beat.who} beat={beat} talking={typing} />

          <div className="dialogue-wrap">
            <div className="dialogue" style={{ borderColor: sp.color }} onClick={next}>
              <div className="nameplate pixel" style={{ background: sp.color }}>
                {sp.name}<span style={{ fontSize: 8 }}>{sp.role}</span>
              </div>
              <p className="dialogue-text" aria-live="polite">
                <span className="sr-only">{beat.text}</span>
                <span aria-hidden="true">{beat.text.slice(0, typed)}</span>
                {!typing && <span className="blink" aria-hidden="true" style={{ color: sp.color }}> ▼</span>}
              </p>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }} onClick={(e) => e.stopPropagation()}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "nowrap", overflow: "hidden", minWidth: 0 }}>
                  <span className="pixel muted" style={{ fontSize: 8 }}>Exhibits</span>
                  {beat.cites.length === 0 && <span className="muted" style={{ fontSize: 22 }}>none cited</span>}
                  {beat.cites.slice(0, 4).map((id) => (
                    <button key={id} type="button" className="chip" aria-pressed={focus === id} onClick={() => setFocus(focus === id ? null : id)}>
                      {id}
                    </button>
                  ))}
                  {beat.cites.length > 4 && (
                    <span className="muted" style={{ fontSize: 22, whiteSpace: "nowrap" }} title={beat.cites.slice(4).join(", ")}>+{beat.cites.length - 4}</span>
                  )}
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 10, flex: "none" }}>
                  <span className="pixel muted" style={{ fontSize: 10 }}>{step + 1} / {beats.length}{waiting ? "+" : ""}</span>
                  <button type="button" className="btn btn-ghost" aria-pressed={autoplay} onClick={() => setAutoplay(!autoplay)} title="Autoplay">
                    {autoplay ? "❚❚" : "Auto"}
                  </button>
                  <button type="button" className="btn btn-ghost" onClick={back} disabled={step === 0} aria-label="Previous line">◀</button>
                  {canFinish ? (
                    <button type="button" className="btn btn-primary pulse" onClick={onVerdict}>Hear verdict ▶</button>
                  ) : waiting && !typing && atEnd ? (
                    <Waiting label={waiting} />
                  ) : (
                    <button type="button" className="btn btn-primary" onClick={next} disabled={atEnd && !typing}>Next ▶</button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        <Locker trial={trial} hot={hot} />
      </div>
      {trial.error && (
        <div className="error-box" role="alert" style={{ position: "absolute", left: 24, right: 360, bottom: 16 }}>
          The trial was interrupted: {trial.error}
        </div>
      )}
    </>
  );
}

const WITNESSES: Who[] = ["biologist", "geneticist", "chemist", "clinician"];

const PLAQUE: Record<string, string> = { Opening: "Court in session", Witnesses: "Witness testimony", Verdict: "Closing" };
const plaqueText = (phase: string) => PLAQUE[phase] ?? phase.replace(/Round (\d+)\/(\d+)/, "Round $1 of $2");

/** A courtroom window onto an animated night sky. */
function SkyWindow({ left, moon, seed }: { left: number; moon?: boolean; seed: number }) {
  return (
    <div className="window" aria-hidden="true" style={{ left }}>
      <Starfield count={10} seed={seed} shooting={false} />
      {moon && <span className="moon" />}
      <span className="cloud" style={{ top: moon ? 70 : 36, animationDuration: `${moon ? 26 : 19}s`, animationDelay: `${-seed % 17}s` }} />
      <span className="mullion-v" />
      <span className="mullion-h" />
    </div>
  );
}

/** The courtroom picture. Memoised on speaker + beat so typing doesn't re-render it. */
const Scene = memo(function Scene({ speaker, beat, talking }: { speaker: Who; beat: Beat; talking: boolean }) {
  const spot = CAST[speaker].spot;
  const cls = (who: Who) => `cast${who === speaker ? " bob" : " dim"}`;
  const s = beat.stamp;
  return (
    <div className="scene">
      <div className="wall" aria-hidden="true" />
      <div className="floor" aria-hidden="true" />
      {/* the courtroom itself stays 944px wide and centred, however wide the screen is */}
      <div className="scene-inner">
        <SkyWindow left={64} seed={11} moon />
        <SkyWindow left={800} seed={23} />
        <div className="plaque pixel" aria-label={`Stage of the trial: ${plaqueText(beat.phase)}`}>{plaqueText(beat.phase)}</div>
        <div className="spot" aria-hidden="true" style={{ height: spot.h, transform: `translateX(${spot.left}px)` }} />

        <div className={cls("judge")} style={{ position: "absolute", left: 416, top: 40 }}><Sprite who="judge" px={7} mouth talking={talking && speaker === "judge"} /></div>
        <div className="wood" style={{ left: 272, top: 136, width: 400, height: 112 }}>
          <span className="pixel" style={{ fontSize: 10, background: "var(--wood-lo)", padding: "8px 12px" }}>The Hon. Judge Owl</span>
        </div>

        <div className={cls("bull")} style={{ position: "absolute", left: 96, top: 184 }}><Sprite who="bull" px={8} mouth talking={talking && speaker === "bull"} /></div>
        <div className="wood" style={{ left: 72, top: 300, width: 176, height: 120 }}>
          <span className="pixel" style={{ fontSize: 12, color: "var(--ink)", background: "var(--bull)", padding: "6px 10px" }}>Bull</span>
          <span style={{ fontSize: 20 }}>for the program</span>
        </div>

        <div className={cls("bear")} style={{ position: "absolute", left: 720, top: 184 }}><Sprite who="bear" px={8} mouth talking={talking && speaker === "bear"} /></div>
        <div className="wood" style={{ left: 696, top: 300, width: 176, height: 120 }}>
          <span className="pixel" style={{ fontSize: 12, color: "var(--ink)", background: "var(--bear)", padding: "6px 10px" }}>Bear</span>
          <span style={{ fontSize: 20 }}>against</span>
        </div>

        <div className="witness-stand">
          <div className="witness-row">
            {WITNESSES.map((w) => (
              <div key={w} className={cls(w)}><Sprite who={w} px={4} mouth talking={talking && speaker === w} /></div>
            ))}
          </div>
          <div className="witness-rail" aria-hidden="true">{[0, 1, 2, 3, 4].map((i) => <span key={i} />)}</div>
          <div className="pixel muted" style={{ marginTop: 8, textAlign: "center", fontSize: 10 }}>Expert witnesses</div>
        </div>

        {s && (
          <div key={beat.key} className="stamp" role="status" style={{ color: STAMP_COLOR[s.kind] }}>
            <span className="pixel" style={{ fontSize: 16 }}>{s.label}</span>
            <span style={{ fontSize: 20, lineHeight: "20px", color: "var(--text)", textAlign: "center" }}>{s.detail}</span>
          </div>
        )}
      </div>
    </div>
  );
});

/** Evidence locker: cited exhibits float to the top. */
const Locker = memo(function Locker({ trial, hot }: { trial: TrialState; hot: Set<string> }) {
  const hotKey = [...hot].sort().join(",");
  const list = useMemo(
    () => [...trial.evidence].sort((a, b) => Number(hot.has(b.id)) - Number(hot.has(a.id))),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- hotKey captures the Set's contents
    [trial.evidence, hotKey],
  );
  return (
    <aside className="locker" aria-label="Evidence locker">
      <div style={{ padding: "16px 16px 12px", borderBottom: "4px solid var(--panel-2)", display: "flex", flexDirection: "column", gap: 6 }}>
        <span className="pixel" style={{ fontSize: 12, color: "var(--judge)" }}>Evidence locker</span>
        <span className="muted" style={{ fontSize: 20 }}>Cited exhibits rise to the top</span>
      </div>
      <div className="locker-list pixel-scroll">
        {list.map((e) => (
          <div key={e.id} className={`exhibit${hot.has(e.id) ? " hot" : ""}`}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <span className="pixel tag" style={{ background: CATEGORY_COLOR[e.category] }}>{e.id}</span>
              {hot.has(e.id) && <span className="pixel" style={{ fontSize: 8, color: "var(--ink)", background: "var(--judge)", padding: "4px 6px" }}>Cited now</span>}
            </div>
            <span className="muted" style={{ fontSize: 16 }}>
              {e.url ? <a href={e.url} target="_blank" rel="noreferrer">{e.source} ↗</a> : e.source}
            </span>
            <span style={{ fontSize: 20, lineHeight: "20px" }}>{e.statement.length > 220 ? e.statement.slice(0, 218) + "…" : e.statement}</span>
          </div>
        ))}
      </div>
    </aside>
  );
});
