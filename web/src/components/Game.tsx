"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { buildBeats } from "@/lib/beats";
import { applyEvent, streamTrial, type TrialRequest } from "@/lib/stream";
import { emptyTrial, trialFromRun, type Run, type TrialState } from "@/lib/types";
import { Courtroom } from "./Courtroom";
import { Discovery } from "./Discovery";
import { Intake } from "./Intake";
import { Stage } from "./Stage";
import { Verdict } from "./Verdict";

type Screen = "intake" | "discovery" | "trial" | "verdict";
type Health = { live: boolean; accessCodeRequired: boolean; model?: string };

export function Game() {
  const [screen, setScreen] = useState<Screen>("intake");
  const [trial, setTrial] = useState<TrialState | null>(null);
  const [step, setStep] = useState(0);
  const [health, setHealth] = useState<Health | null>(null);
  const [intakeError, setIntakeError] = useState<string>();
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    fetch("/api/health")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((h) => setHealth({ live: h.llmConfigured !== false, accessCodeRequired: !!h.accessCodeRequired, model: h.model }))
      .catch(() => setHealth({ live: false, accessCodeRequired: false }));
    return () => abort.current?.abort();
  }, []);

  const beats = useMemo(() => (trial ? buildBeats(trial) : []), [trial]);

  const startDemo = useCallback(async () => {
    const run: Run = await fetch("/demo/pcsk9.json").then((r) => r.json());
    setTrial(trialFromRun(run));
    setStep(0);
    setScreen("discovery");
  }, []);

  const startLive = useCallback(async (req: TrialRequest) => {
    abort.current?.abort();
    const ctrl = new AbortController();
    abort.current = ctrl;
    setIntakeError(undefined);
    setTrial(emptyTrial("live", req.rounds));
    setStep(0);
    setScreen("discovery");
    try {
      await streamTrial(req, (ev) => setTrial((t) => (t ? applyEvent(t, ev) : t)), ctrl.signal);
    } catch (e) {
      if (ctrl.signal.aborted) return;
      const msg = e instanceof Error ? e.message : String(e);
      setTrial((t) => (t && t.case ? { ...t, error: msg } : t));
      setScreen((s) => (s === "discovery" ? "intake" : s));
      setIntakeError(msg);
    }
  }, []);

  const toIntake = () => {
    abort.current?.abort();
    setScreen("intake");
  };

  return (
    <Stage>
      {screen === "intake" && (
        <Intake health={health} error={intakeError} busy={false} onStart={startLive} onDemo={startDemo} />
      )}
      {screen === "discovery" && trial && (
        <Discovery trial={trial} onEnter={() => setScreen("trial")} onCancel={toIntake} />
      )}
      {screen === "trial" && trial && (
        <Courtroom trial={trial} beats={beats} step={step} setStep={setStep} onVerdict={() => setScreen("verdict")} />
      )}
      {screen === "verdict" && trial && (
        <Verdict trial={trial} onReplay={() => { setStep(0); setScreen("trial"); }} onNew={toIntake} />
      )}
    </Stage>
  );
}
