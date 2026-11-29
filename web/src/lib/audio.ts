/**
 * Tiny Web Audio layer for the courtroom.
 *
 * Two sounds: a dialogue blip (one short sample fired per few characters, so
 * the sound tracks the typewriter exactly) and a gavel strike for the verdict.
 *
 * Browsers refuse to start audio before a user gesture, so the context is
 * created lazily on the first click and resumed if it was suspended.
 */

export type Sound = "blip" | "gavel";

const FILES: Record<Sound, string> = {
  blip: "/audio/blip.wav",
  gavel: "/audio/gavel.wav",
};

const MUTE_KEY = "tribunal:muted";

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;
const buffers = new Map<Sound, AudioBuffer>();
const listeners = new Set<(m: boolean) => void>();

export function isMuted() {
  return muted;
}

export function onMuteChange(fn: (m: boolean) => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function setMuted(next: boolean) {
  muted = next;
  try {
    localStorage.setItem(MUTE_KEY, next ? "1" : "0");
  } catch {}
  if (master && ctx) master.gain.setTargetAtTime(next ? 0 : 1, ctx.currentTime, 0.01);
  listeners.forEach((fn) => fn(next));
}

/** Create the context and load the samples. Safe to call repeatedly. */
export function initAudio() {
  if (typeof window === "undefined") return;
  if (!ctx) {
    try {
      muted = localStorage.getItem(MUTE_KEY) === "1";
    } catch {}
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 1;
    master.connect(ctx.destination);
    for (const name of Object.keys(FILES) as Sound[]) {
      fetch(FILES[name])
        .then((r) => r.arrayBuffer())
        .then((b) => ctx!.decodeAudioData(b))
        .then((buf) => buffers.set(name, buf))
        .catch(() => {}); // sound is a nicety; never break the page over it
    }
  }
  if (ctx.state === "suspended") void ctx.resume();
}

/** Play a loaded sample. `rate` shifts pitch, giving each character a voice. */
export function play(sound: Sound, { rate = 1, gain = 1 }: { rate?: number; gain?: number } = {}) {
  if (muted || !ctx || !master) return;
  const buf = buffers.get(sound);
  if (!buf || ctx.state !== "running") return;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = rate;
  const g = ctx.createGain();
  g.gain.value = gain;
  src.connect(g).connect(master);
  src.start();
}
