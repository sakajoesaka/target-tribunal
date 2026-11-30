/**
 * Tiny Web Audio layer for the courtroom.
 *
 * Two sounds: a dialogue blip (one short sample fired per few characters, so
 * the sound tracks the typewriter exactly) and a gavel strike for the verdict.
 * Two music beds sit under them, one for the approach and one for the court.
 *
 * Browsers refuse to start audio before a user gesture, so the context is
 * created lazily on the first click and resumed if it was suspended.
 */

export type Sound = "blip" | "gavel";

const FILES: Record<Sound, string> = {
  blip: "/audio/blip.wav",
  gavel: "/audio/gavel.wav",
};

/** The two music beds. One plays at a time; switching crossfades. */
export type Track = "theme" | "court";

const MUSIC: Record<Track, { src: string; beats: number; bpm: number; gain: number }> = {
  // Front door, reception, help, docket and discovery.
  theme: { src: "/audio/theme.m4a", beats: 8, bpm: 92, gain: 0.42 },
  // Under the trial and the ruling. Kept well down: the court has to be
  // audible over it, and the dialogue blips are short and quiet.
  court: { src: "/audio/court.m4a", beats: 8, bpm: 93, gain: 0.15 },
};

/**
 * Where the bar actually ends. AAC pads the end of a file — measured at 249
 * samples for the theme and 675 for the courtroom loop — so looping on the
 * decoded length puts a stutter on every repeat. Both tracks are exactly
 * eight beats, so the true loop point is arithmetic.
 */
const loopSeconds = (t: Track) => (MUSIC[t].beats * 60) / MUSIC[t].bpm;

const FADE = 0.6; // seconds, for a crossfade between beds

const MUTE_KEY = "tribunal:muted";

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;
const buffers = new Map<Sound, AudioBuffer>();
const listeners = new Set<(m: boolean) => void>();

// Music state. `wanted` is the bed that should be playing; it may be set
// before any audio exists, because nothing can start until the first gesture.
let wanted: Track | null = null;
let playing: Track | null = null;
let musicSrc: AudioBufferSourceNode | null = null;
let musicGain: GainNode | null = null;
const musicBuffers = new Map<Track, AudioBuffer>();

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
  // A bed may have been asked for before this point; start it now.
  if (wanted && wanted !== playing) startMusic(wanted);
}

/**
 * Ask for a music bed, or `null` for silence. Safe to call before the first
 * gesture and safe to call repeatedly with the same track.
 */
export function setMusic(track: Track | null) {
  if (track === wanted) return;
  wanted = track;
  if (!ctx || ctx.state !== "running") return; // picked up by initAudio
  if (track) startMusic(track);
  else stopMusic();
}

/** Fade the current bed out and let it stop on its own. */
function stopMusic() {
  if (!ctx || !musicSrc || !musicGain) return;
  const src = musicSrc;
  const g = musicGain;
  musicSrc = null;
  musicGain = null;
  playing = null;
  g.gain.cancelScheduledValues(ctx.currentTime);
  g.gain.setValueAtTime(g.gain.value, ctx.currentTime);
  g.gain.linearRampToValueAtTime(0, ctx.currentTime + FADE);
  src.stop(ctx.currentTime + FADE + 0.05);
}

function startMusic(track: Track) {
  if (!ctx || !master) return;
  stopMusic();
  playing = track;

  const begin = (buf: AudioBuffer) => {
    // Another bed may have been asked for while this one was downloading.
    if (!ctx || !master || wanted !== track) return;
    const g = ctx.createGain();
    g.gain.value = 0;
    g.gain.linearRampToValueAtTime(MUSIC[track].gain, ctx.currentTime + FADE);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.loopStart = 0;
    src.loopEnd = Math.min(loopSeconds(track), buf.duration);
    src.connect(g).connect(master);
    src.start();
    musicSrc = src;
    musicGain = g;
    playing = track;
  };

  const cached = musicBuffers.get(track);
  if (cached) return begin(cached);
  fetch(MUSIC[track].src)
    .then((r) => r.arrayBuffer())
    .then((b) => ctx!.decodeAudioData(b))
    .then((buf) => {
      musicBuffers.set(track, buf);
      begin(buf);
    })
    .catch(() => {}); // music is a nicety; never break the page over it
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
