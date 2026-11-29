"""Build the game's two sound files.

    uv run python design/audio.py [path-to-dialogue-source.mp3]

1. The dialogue blip. The source recording is a long take of a pixel-game text
   sound: ~450 short blips separated by silence (only ~30% of the file carries
   any signal). Looping that would play silence while a character talks, so we
   find the cleanest single blip, normalise it and export ~30 ms. The app fires
   that sample once per few characters, which keeps the sound exactly in step
   with the typewriter.

2. The gavel. Synthesised from a noise transient plus the resonant modes of a
   wood block, so there is no third-party sample to license.

Needs only the standard library plus numpy; MP3 decoding uses macOS afconvert.
"""

from __future__ import annotations

import subprocess
import sys
import tempfile
import wave
from pathlib import Path

import numpy as np

SR = 44100
OUT = Path(__file__).resolve().parent.parent / "web" / "public" / "audio"


def save(path: Path, x: np.ndarray, sr: int = SR) -> None:
    x = np.clip(x, -1, 1)
    with wave.open(str(path), "w") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes((x * 32767).astype(np.int16).tobytes())
    print(f"{path.name}: {len(x) / sr * 1000:.0f} ms, peak {np.abs(x).max():.2f}, {path.stat().st_size} bytes")


def decode(src: Path) -> tuple[np.ndarray, int]:
    """Any audio file -> mono float32, via the decoder built into macOS."""
    if not src.is_file():
        raise SystemExit(
            f"No such audio file: {src}\n"
            "Pass the real path to a sound file, for example:\n"
            "  uv run python design/audio.py ~/Downloads/my-blip.mp3"
        )
    with tempfile.TemporaryDirectory() as tmp:
        wav = Path(tmp) / "decoded.wav"
        done = subprocess.run(
            ["afconvert", "-f", "WAVE", "-d", f"LEI16@{SR}", "-c", "1", str(src), str(wav)],
            capture_output=True, text=True,
        )
        if done.returncode != 0:
            raise SystemExit(f"Could not decode {src.name}: {done.stderr.strip() or 'afconvert failed'}")
        with wave.open(str(wav)) as w:
            sr = w.getframerate()
            a = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16)
    return a.astype(np.float32) / 32768, sr


def extract_blip(src: Path) -> None:
    a, sr = decode(src)
    hop = sr // 200  # 5 ms envelope
    env = np.sqrt((a[: len(a) // hop * hop].reshape(-1, hop) ** 2).mean(axis=1))

    # contiguous runs above a floor relative to the loudest point
    loud = env > env.max() * 0.06
    runs, start = [], None
    for i, on in enumerate(loud):
        if on and start is None:
            start = i
        elif not on and start is not None:
            runs.append((start, i))
            start = None
    if start is not None:
        runs.append((start, len(loud)))
    runs = [r for r in runs if r[1] - r[0] >= 2]
    sound = sum(e - s for s, e in runs) * hop / sr
    print(f"source: {len(a) / sr:.1f}s, {len(runs)} blips, {100 * sound / (len(a) / sr):.0f}% carries sound")

    s0, e0 = max(runs, key=lambda r: env[r[0]:r[1]].max())
    pad = int(0.004 * sr)
    seg = a[max(0, s0 * hop - pad): e0 * hop + pad].copy()
    seg = seg / (np.abs(seg).max() + 1e-9) * 0.85          # normalise: the source is quiet
    fade = min(int(0.003 * sr), len(seg) // 4)             # fades, or it clicks
    seg[:fade] *= np.linspace(0, 1, fade)
    seg[-fade:] *= np.linspace(1, 0, fade)
    save(OUT / "blip.wav", seg, sr)


def make_gavel() -> None:
    rng = np.random.default_rng(7)
    t = np.arange(int(SR * 0.26)) / SR
    click = rng.standard_normal(len(t)) * np.exp(-t * 420)  # the strike
    body = sum(                                             # wood block resonances
        amp * np.sin(2 * np.pi * f * t) * np.exp(-t * decay)
        for f, amp, decay in [(196, 1.0, 26), (330, 0.55, 34), (523, 0.30, 46), (880, 0.16, 70)]
    )
    knock = 0.55 * click + body
    knock *= np.minimum(1, t / 0.0006)                      # no DC pop on the first sample
    knock = knock / np.abs(knock).max() * 0.9
    fade = int(0.01 * SR)
    knock[-fade:] *= np.linspace(1, 0, fade)
    save(OUT / "gavel.wav", knock)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    make_gavel()
    if len(sys.argv) > 1:
        extract_blip(Path(sys.argv[1]))
    else:
        print("no dialogue source given; kept the existing blip.wav")
