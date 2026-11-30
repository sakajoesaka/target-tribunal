"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { setMusic } from "@/lib/audio";
import { buildBeats } from "@/lib/beats";
import { getRun, recordRun } from "@/lib/history";
import type { ModeId } from "@/lib/modes";
import { applyEvent, streamTrial, type TrialRequest } from "@/lib/stream";
import { emptyTrial, trialFromRun, type Run, type TrialState } from "@/lib/types";
import { Courtroom } from "./Courtroom";
import { CourtInSession } from "./CourtInSession";
import { Discovery } from "./Discovery";
import { Docket } from "./Docket";
import { Help } from "./Help";
import { Intake } from "./Intake";
import { Lobby } from "./Lobby";
import { Stage } from "./Stage";
import { Verdict } from "./Verdict";

type Screen = "intake" | "lobby" | "help" | "docket" | "discovery" | "trial" | "verdict";
type Health = { live: boolean; accessCodeRequired: boolean; model?: string };

/** Screens that are part of a case, and so share the courtroom music. */
const CASE_SCREENS: Screen[] = ["discovery", "trial", "verdict"];

export function Game() {
  const [screen, setScreen] = useState<Screen>("intake");
  const [mode, setMode] = useState<ModeId>("target");
  const [trial, setTrial] = useState<TrialState | null>(null);
  const [step, setStep] = useState(0);
  const [health, setHealth] = useState<Health | null>(null);
  const [intakeError, setIntakeError] = useState<string>();
  // the disease the docket is screening, kept so "back" from a trial returns to it
  const [docketDisease, setDocketDisease] = useState<string>();
  // Which screen the courtroom was entered from, so "back" always returns there.
  const [returnTo, setReturnTo] = useState<Screen>("lobby");
  // Where "? How it works" was opened from, so closing help goes back, not home.
  const [helpFrom, setHelpFrom] = useState<Screen>("intake");
  // True while the court-in-session sweep plays over the courtroom.
  const [opening, setOpening] = useState(false);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    fetch("/api/health")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((h) => setHealth({ live: h.llmConfigured !== false, accessCodeRequired: !!h.accessCodeRequired, model: h.model }))
      .catch(() => setHealth({ live: false, accessCodeRequired: false }));
    return () => abort.current?.abort();
  }, []);

  const beats = useMemo(() => (trial ? buildBeats(trial) : []), [trial]);

  // The courtroom bed covers the case itself — discovery, the trial and the
  // ruling — so the music does not change again once a case is under way.
  // The title theme holds the front door, reception, help and the docket.
  // Nothing can actually sound until the first click, so this only records
  // the wish until then (see lib/audio).
  useEffect(() => {
    setMusic(CASE_SCREENS.includes(screen) ? "court" : "theme");
  }, [screen]);

  const showRun = useCallback((r: Run, at: Screen) => {
    abort.current?.abort();
    setTrial(trialFromRun(r));
    setStep(0);
    setScreen(at);
  }, []);

  const startRecording = useCallback(async (path: string) => {
    const recorded: Run = await fetch(path).then((r) => r.json());
    showRun(recorded, "discovery");
  }, [showRun]);

  /** Court is called into session on the way in, live or replayed. */
  const enterCourt = useCallback(() => {
    setOpening(true);
    setScreen("trial");
  }, []);

  const replay = useCallback((id: string) => {
    const saved = getRun(id);
    if (!saved) return;
    showRun(saved, "trial");
    setOpening(true);
  }, [showRun]);

  const startLive = useCallback(async (req: TrialRequest) => {
    abort.current?.abort();
    const ctrl = new AbortController();
    abort.current = ctrl;
    setIntakeError(undefined);
    setTrial(emptyTrial("live", req.rounds));
    setStep(0);
    setScreen("discovery");
    try {
      await streamTrial(req, (ev) => {
        setTrial((t) => (t ? applyEvent(t, ev) : t));
        // File it the moment the verdict lands. Only a live trial reaches here,
        // so a replay or the recording can never be saved a second time.
        if (ev.type === "verdict") recordRun(ev.run as Run, mode);
      }, ctrl.signal);
    } catch (e) {
      if (ctrl.signal.aborted) return;
      const msg = e instanceof Error ? e.message : String(e);
      setTrial((t) => (t && t.case ? { ...t, error: msg } : t));
      setScreen((s) => (s === "discovery" ? returnTo : s));
      setIntakeError(msg);
    }
  }, [returnTo, mode]);

  const openMode = useCallback((m: ModeId) => {
    setMode(m);
    setDocketDisease(undefined);
    setIntakeError(undefined);
    setReturnTo("lobby");
    setScreen("lobby");
  }, []);

  const openDocket = useCallback((disease: string) => {
    setDocketDisease(disease);
    setReturnTo("docket");
    setScreen("docket");
  }, []);

  const openHelp = (from: Screen) => {
    setHelpFrom(from);
    setScreen("help");
  };

  const toIntake = () => {
    abort.current?.abort();
    setDocketDisease(undefined); // leaving mode-ward clears the docket we came from
    setScreen("intake");
  };

  const backFromTrial = () => {
    abort.current?.abort();
    setScreen(returnTo);
  };

  // Stable, so the sweep's effect is not torn down and restarted mid-animation.
  const closeOpening = useCallback(() => setOpening(false), []);

  return (
    <Stage>
      {screen === "intake" && (
        <Intake health={health} onOpen={openMode} onHelp={() => openHelp("intake")} onReplay={replay} />
      )}
      {screen === "help" && (
        <Help onBack={() => setScreen(helpFrom)} onOpen={openMode} />
      )}
      {screen === "lobby" && (
        <Lobby
          mode={mode}
          health={health}
          error={intakeError}
          onStart={startLive}
          onDocket={openDocket}
          onRecording={startRecording}
          onReplay={replay}
          onHelp={() => openHelp("lobby")}
          onBack={toIntake}
        />
      )}
      {screen === "docket" && (
        <Docket
          initial={docketDisease}
          live={health?.live ?? false}
          onTrial={(symbol, disease) => startLive({ target: symbol, disease, rounds: 2, fromScreen: true })}
          onBack={() => setScreen("lobby")}
        />
      )}
      {screen === "discovery" && trial && (
        <Discovery trial={trial} onEnter={enterCourt} onCancel={backFromTrial} />
      )}
      {screen === "trial" && trial && (
        <Courtroom trial={trial} beats={beats} step={step} setStep={setStep}
          hold={opening} onVerdict={() => setScreen("verdict")} />
      )}
      {screen === "verdict" && trial && (
        <Verdict
          trial={trial}
          onReplay={() => { setStep(0); setScreen("trial"); }}
          newLabel={returnTo === "docket" ? "← Docket" : "← Back"}
          onNew={backFromTrial}
        />
      )}
      {/* Last, so it covers the page it is introducing. */}
      {opening && screen === "trial" && <CourtInSession onDone={closeOpening} />}
    </Stage>
  );
}
