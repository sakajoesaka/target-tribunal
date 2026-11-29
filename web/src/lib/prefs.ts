/**
 * Reading-speed preference, kept outside React so it survives remounts and can
 * be read during render without a hydration mismatch (see useSyncExternalStore).
 */

export const SPEEDS = [
  { label: "Slow", cps: 28 },
  { label: "Normal", cps: 60 },
  { label: "Fast", cps: 110 },
];

const KEY = "tribunal:speed";
const DEFAULT = 1;

let speed: number | null = null;
const listeners = new Set<() => void>();

export function getSpeed(): number {
  if (speed === null) {
    speed = DEFAULT;
    try {
      // Number(null) is 0, which would silently pin everyone to "Slow".
      const raw = localStorage.getItem(KEY);
      if (raw !== null) {
        const saved = Number(raw);
        if (Number.isInteger(saved) && SPEEDS[saved]) speed = saved;
      }
    } catch {}
  }
  return speed;
}

/** Server render (and hydration) always starts from the default. */
export const getServerSpeed = () => DEFAULT;

export function setSpeed(next: number) {
  speed = ((next % SPEEDS.length) + SPEEDS.length) % SPEEDS.length;
  try {
    localStorage.setItem(KEY, String(speed));
  } catch {}
  listeners.forEach((fn) => fn());
}

export function subscribeSpeed(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}


/* ---------------------------------------------- evidence locker open state */

const LOCKER_KEY = "tribunal:locker";
let lockerOpen: boolean | null = null;
const lockerListeners = new Set<() => void>();

export function getLockerOpen(): boolean {
  if (lockerOpen === null) {
    lockerOpen = true;
    try {
      lockerOpen = localStorage.getItem(LOCKER_KEY) !== "0";
    } catch {}
  }
  return lockerOpen;
}

export const getServerLockerOpen = () => true;

export function setLocker(open: boolean) {
  lockerOpen = open;
  try {
    localStorage.setItem(LOCKER_KEY, open ? "1" : "0");
  } catch {}
  lockerListeners.forEach((fn) => fn());
}

export function subscribeLocker(fn: () => void): () => void {
  lockerListeners.add(fn);
  return () => {
    lockerListeners.delete(fn);
  };
}
