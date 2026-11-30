"use client";

import { memo, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { meterAt, thoughtsAt, waitingOn, type Beat } from "@/lib/beats";
import { play } from "@/lib/audio";
import {
  getLockerOpen, getServerLockerOpen, getServerSpeed, getSpeed, setLocker, setSpeed, SPEEDS,
  subscribeLocker, subscribeSpeed,
} from "@/lib/prefs";
import { CAST, CATEGORY_COLOR, VOICE, type Who } from "@/lib/cast";
import type { TrialState } from "@/lib/types";
import { PixelMark } from "./PixelMark";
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

const WITNESSES: Who[] = ["biologist", "geneticist", "chemist", "clinician"];

const STAMP_COLOR = {
  verified: "var(--verified)",
  uncited: "var(--muted)",
  struck: "var(--struck)",
  challenged: "var(--struck)",
  overstated: "var(--judge)",
  concession: "var(--judge)",
  gavel: "var(--judge)",
} as const;


const BLIP_MS = 68; // minimum gap between dialogue blips

interface Props {
  trial: TrialState;
  beats: Beat[];
  step: number;
  setStep: (n: number) => void;
  /** True while the court-in-session sweep is still covering the screen. */
  hold?: boolean;
  onVerdict: () => void;
}

export function Courtroom({ trial, beats, step, setStep, hold = false, onVerdict }: Props) {
  const beat = beats[Math.min(step, beats.length - 1)];
  const [typed, setTyped] = useState(0); // characters revealed
  const [focus, setFocus] = useState<string | null>(null);
  const [autoplay, setAutoplay] = useState(false);
  const speed = useSyncExternalStore(subscribeSpeed, getSpeed, getServerSpeed);
  const lockerOpen = useSyncExternalStore(subscribeLocker, getLockerOpen, getServerLockerOpen);
  const reduced = useRef(false);
  const skipped = useRef(false); // set when the reader skips ahead, so the blips stop too
  const [thinking, setThinking] = useState<Who | null>(null);

  const atEnd = step >= beats.length - 1;
  // Under the sweep nothing is revealed at all; the typewriter starts over
  // the moment `hold` clears.
  const shown = hold ? 0 : typed;
  const typing = !!beat && shown < beat.text.length;
  const canFinish = atEnd && !!trial.verdict;
  const waiting = atEnd && !trial.verdict ? (trial.error ? null : waitingOn(trial)) : null;

  useEffect(() => {
    reduced.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }, []);

  // Typewriter: reveal the current line with requestAnimationFrame.
  //
  // Keyed on the line's identity and contents, NOT on the beat object. While a
  // trial is streaming, every event (each log line included) rebuilds the beat
  // array, so `beat` is a fresh object many times a second. Depending on it
  // restarted the line from zero — and replayed its blips — over and over.
  const line = beat ? { key: beat.key, text: beat.text, who: beat.who } : null;
  useEffect(() => {
    if (!line) return;
    // Nobody speaks behind the curtain. The courtroom mounts under the
    // court-in-session sweep, so without this the first line types itself out
    // — blips and all — while the doors are still shut. The effect runs again
    // when `hold` clears, and the line starts from the beginning.
    if (hold) return;
    if (reduced.current) {
      setTyped(line.text.length);
      return;
    }
    setTyped(0);
    skipped.current = false;
    let raf = 0;
    let blipped = 0; // characters already sounded (not the same as drawn)
    let lastBlip = 0;
    const cps = SPEEDS[speed].cps;
    const rate = VOICE[line.who] ?? 1;
    const start = performance.now();
    const tick = (now: number) => {
      if (skipped.current) return; // reader jumped to the end: no more text, no more sound
      const n = Math.min(line.text.length, Math.floor(((now - start) / 1000) * cps));
      // Never move backwards: a skip (typed = full length) must not be undone by the next frame.
      setTyped((prev) => (n > prev ? n : prev));
      if (n > blipped) {
        const ch = line.text[n - 1];
        if (now - lastBlip >= BLIP_MS && ch && ch.trim()) {
          lastBlip = now;
          play("blip", { rate: rate * (0.97 + Math.random() * 0.06), gain: 0.5 });
        }
        blipped = n;
      }
      if (n < line.text.length) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- identity, not the object
  }, [line?.key, line?.text, line?.who, speed, hold]);

  const next = () => {
    if (hold) return; // the sweep is still covering the courtroom
    if (typing) {
      skipped.current = true; // stops the typewriter loop, and with it the blips
      setTyped(beat.text.length);
      return;
    }
    if (!atEnd) {
      setFocus(null);
      // `thinking` deliberately survives: an open bubble stays open and its
      // text follows that character's latest thought, so the reader does not
      // have to re-click them after every line.
      setStep(step + 1);
    } else if (canFinish) onVerdict();
  };
  const back = () => {
    if (hold) return;
    if (step > 0) {
      setFocus(null);
      setStep(step - 1);
    }
  };
  const cycleSpeed = () => setSpeed(speed + 1);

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
    if (hold || !autoplay || typing || (atEnd && !canFinish)) return;
    const t = setTimeout(() => nextRef.current(), 1800);
    return () => clearTimeout(t);
  }, [hold, autoplay, typing, atEnd, canFinish, step]);

  // Recomputed only when the step changes, not on every typed character.
  const thoughts = useMemo(() => thoughtsAt(trial, beats, step), [trial, beats, step]);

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
          <Scene speaker={beat.who} beat={beat} talking={typing}
            thoughts={thoughts} thinking={thinking} onThink={setThinking} />

          <div className="dialogue-wrap">
            <div className="dialogue" style={{ borderColor: sp.color }} onClick={next}>
              <div className="nameplate pixel" style={{ background: sp.color }}>
                {sp.name}<span style={{ fontSize: 8 }}>{sp.role}</span>
              </div>
              <p className="dialogue-text" aria-live="polite">
                <span className="sr-only">{beat.text}</span>
                <span aria-hidden="true">{beat.text.slice(0, shown)}</span>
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
                  <button type="button" className="btn btn-ghost" onClick={cycleSpeed}
                    title="Reading speed" aria-label={`Reading speed: ${SPEEDS[speed].label}. Click to change.`}>
                    {SPEEDS[speed].label}
                  </button>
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

        {lockerOpen ? (
          <Locker trial={trial} hot={hot} onClose={() => setLocker(false)} />
        ) : (
          <button type="button" className="locker-tab" onClick={() => setLocker(true)}
            aria-label={`Open the evidence locker, ${trial.evidence.length} exhibits`}>
            <span className="pixel">Evidence {trial.evidence.length} ❮</span>
          </button>
        )}
      </div>
      {trial.error && (
        <div className="error-box" role="alert" style={{ position: "absolute", left: 24, right: 360, bottom: 16 }}>
          The trial was interrupted: {trial.error}
        </div>
      )}
    </>
  );
}

interface SceneProps {
  speaker: Who;
  beat: Beat;
  talking: boolean;
  thoughts: Partial<Record<Who, string>>;
  thinking: Who | null;
  onThink: (w: Who | null) => void;
}

/** A character you can click to see what they are privately thinking. */
function Actor({
  who, px, left, top, speaker, talking, thinking, onThink, thought,
}: {
  who: Who; px: number; left?: number; top?: number; speaker: Who; talking: boolean;
  thinking: Who | null; onThink: (w: Who | null) => void; thought?: string;
}) {
  const active = who === speaker;
  const open = thinking === who;
  return (
    <div className="actor-slot" style={left === undefined ? undefined : { position: "absolute", left, top }}>
      <button
        type="button"
        className={`actor cast${active ? " bob" : " dim"}`}
        onClick={(e) => { e.stopPropagation(); onThink(open ? null : who); }}
        aria-expanded={open}
        aria-label={`${CAST[who].name}: show what they are thinking`}
      >
        <Sprite who={who} px={px} mouth talking={talking && active} />
      </button>
      {open && thought && (
        <div className={`thought-bubble ${CAST[who].bubble}`} role="status">
          <span className="pixel" style={{ fontSize: 8, color: CAST[who].color }}>{CAST[who].name} is thinking</span>
          {/* scrolls rather than truncating: a long aside is worth reading in full */}
          <div className="thought-text pixel-scroll">{thought}</div>
        </div>
      )}
    </div>
  );
}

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

/** The courtroom picture. Memoised so typing doesn't re-render it. */
const Scene = memo(function Scene({ speaker, beat, talking, thoughts, thinking, onThink }: SceneProps) {
  const spot = CAST[speaker].spot;
  const s = beat.stamp;
  const actor = (who: Who, px: number, left?: number, top?: number) => (
    <Actor who={who} px={px} left={left} top={top} speaker={speaker} talking={talking}
      thinking={thinking} onThink={onThink} thought={thoughts[who]} />
  );
  return (
    <div className="scene" onClick={() => onThink(null)}>
      <div className="wall" aria-hidden="true" />
      <div className="floor" aria-hidden="true" />
      {/* the courtroom itself stays 944px wide and centred, however wide the screen is */}
      <div className="scene-inner">
        <SkyWindow left={64} seed={11} moon />
        <SkyWindow left={800} seed={23} />
        <div className="plaque pixel" aria-label={`Stage of the trial: ${plaqueText(beat.phase)}`}>{plaqueText(beat.phase)}</div>
        {/* The raised dais the bench stands on. Without it the bench hung in
            mid-air: the floor line is at 288 and the bench ended at 248, so
            there was nothing underneath it. Drawn BEFORE the spotlight, so the
            light falls across the step instead of the step covering it. */}
        <div className="dais" aria-hidden="true" />
        <div className="spot" aria-hidden="true" style={{ height: spot.h, transform: `translateX(${spot.left}px)` }} />

        {/* Smaller and higher up the stage than the advocates: further back. */}
        {actor("judge", 6, 424, 124)}
        {actor("clerk", 4, 580, 152)}
        <div className="wood" style={{ left: 296, top: 196, width: 352, height: 92 }}>
          <span className="pixel" style={{ fontSize: 9, background: "var(--wood-lo)", padding: "7px 10px" }}>The Hon. Judge Owl</span>
          <span className="pixel" style={{ fontSize: 8, color: "var(--clerk)" }}>Clerk</span>
        </div>

        {actor("bull", 8, 96, 184)}
        <div className="wood" style={{ left: 72, top: 300, width: 176, height: 120 }}>
          <span className="pixel" style={{ fontSize: 12, color: "var(--ink)", background: "var(--bull)", padding: "6px 10px" }}>Bull</span>
          <span style={{ fontSize: 20 }}>for</span>
        </div>

        {actor("bear", 8, 720, 184)}
        <div className="wood" style={{ left: 696, top: 300, width: 176, height: 120 }}>
          <span className="pixel" style={{ fontSize: 12, color: "var(--ink)", background: "var(--bear)", padding: "6px 10px" }}>Bear</span>
          <span style={{ fontSize: 20 }}>against</span>
        </div>

        <div className="witness-stand">
          <div className="witness-row">{WITNESSES.map((w) => <div key={w}>{actor(w, 4)}</div>)}</div>
          <div className="witness-rail" aria-hidden="true">{[0, 1, 2, 3, 4].map((i) => <span key={i} />)}</div>
          <div className="pixel muted" style={{ marginTop: 8, textAlign: "center", fontSize: 10 }}>Expert witnesses</div>
        </div>

        {s && (
          <div key={beat.key} className="stamp" role="status" style={{ color: STAMP_COLOR[s.kind] }}>
            <span style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <PixelMark kind={s.kind} size={30} />
              <span className="pixel" style={{ fontSize: 16 }}>{s.label}</span>
            </span>
            <span style={{ fontSize: 20, lineHeight: "20px", color: "var(--text)", textAlign: "center" }}>{s.detail}</span>
          </div>
        )}
      </div>
    </div>
  );
});

/** Evidence locker: cited exhibits float to the top. */
const Locker = memo(function Locker({ trial, hot, onClose }: { trial: TrialState; hot: Set<string>; onClose: () => void }) {
  const hotKey = [...hot].sort().join(",");
  const list = useMemo(
    () => [...trial.evidence].sort((a, b) => Number(hot.has(b.id)) - Number(hot.has(a.id))),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- hotKey captures the Set's contents
    [trial.evidence, hotKey],
  );
  return (
    <aside className="locker" aria-label="Evidence locker">
      <div style={{ padding: "16px 16px 12px", borderBottom: "4px solid var(--panel-2)", display: "flex", flexDirection: "column", gap: 6 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <span className="pixel" style={{ fontSize: 12, color: "var(--judge)" }}>Evidence locker</span>
          <button type="button" className="locker-close pixel" onClick={onClose} aria-label="Close the evidence locker">❯</button>
        </div>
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
