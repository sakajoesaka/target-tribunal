# Sound files

| File | Origin | Licence |
|---|---|---|
| `gavel.wav` | Synthesised from scratch by `design/audio.py` (noise transient + wood-block resonances). No sample used. | Ours, free to use |
| `blip.wav` | A ~30 ms excerpt of a downloaded "pixel game text dialogue" sound effect, normalised by `design/audio.py`. | **Unverified — check before publishing** |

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
