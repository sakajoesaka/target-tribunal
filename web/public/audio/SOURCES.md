# Sound files

| File | Origin | Licence |
|---|---|---|
| `gavel.wav` | Synthesised from scratch by `design/audio.py` (noise transient + wood-block resonances). No sample used. | Ours, free to use |
| `blip.wav` | A ~30 ms excerpt of a downloaded "pixel game text dialogue" sound effect, normalised by `design/audio.py`. | **Unverified — check before publishing** |
| `theme.m4a` | Written for this project by the author. Title bed, 8 beats at 92 bpm. | Ours, free to use |
| `court.m4a` | Written for this project by the author. Courtroom bed, 8 beats at 93 bpm. | Ours, free to use |

## The music

Both beds are two-bar loops. The sources are 44.1 kHz stereo WAV in
`design/audio-source/` (git-ignored, ~0.9 MB each); what ships is 96 kbps
mono AAC at ~66 KB each, made with the macOS encoder:

```bash
afconvert -f m4af -d aac -b 96000 -c 1 design/audio-source/<file>.wav web/public/audio/<name>.m4a
```

**They must not be looped on the decoded length.** AAC pads the end of a
file — measured in Chrome at 249 samples for `theme` and 675 for `court` —
so a plain `loop = true` stutters on every repeat. `lib/audio.ts` sets
`loopEnd` from the tempo instead (`beats * 60 / bpm`), which is exact. If
either track is re-recorded at a different tempo or length, update `MUSIC`
there to match.

`blip.wav` is derived from a third-party recording whose licence we have not
confirmed. This repository is public. Before using it anywhere that matters,
either confirm the original is free to reuse or replace it: drop a new source
file in and run

```bash
# use a real path to a sound file you have, e.g.
uv run python design/audio.py ~/Downloads/my-blip.mp3
```

Freely licensed alternatives: [Kenney](https://kenney.nl/assets/interface-sounds)
(CC0) and [freesound.org](https://freesound.org) (filter by CC0).
