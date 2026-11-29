"""Render the Target Tribunal cast to 16x16 PNGs (no dependencies).

    uv run python design/sprites.py      -> design/sprites/<who>.png

Each sprite is one tiny image; the browser scales it with
`image-rendering: pixelated`, which is far cheaper than drawing 256 elements.
"""

from __future__ import annotations

import struct
import zlib
from pathlib import Path

OUTLINE = "#120f1c"

SCI = [
    "................",
    ".....kkkkkk.....",
    "....khhhhhhk....",
    "...khhhhhhhhk...",
    "...kffffffffk...",
    "...kfkffffkfk...",
    "...kffffffffk...",
    "....kffmmffk....",
    ".....kffffk.....",
    "...kWWWWWWWWk...",
    "..kWWWWccWWWWk..",
    "..kWWWWccWWWWk..",
    "..kWWWWWWWWWWk..",
    "..kWWWWWWWWWWk..",
    "...kkkkkkkkkk...",
    "................",
]
GOGGLES = SCI[:5] + ["...kGGGffGGGk..."] + SCI[6:]

# Mouth-open frame: pixels to overwrite for the "talking" version of each
# sprite, as (row, column, palette key). Paired with the closed-mouth frame,
# these two images alternate while a character speaks.
TALK: dict[str, list[tuple[int, int, str]]] = {
    # owl beak opens downward
    "judge": [(9, 7, "y"), (9, 8, "y")],
    # bull: dark gap under the muzzle
    "bull": [(10, 6, "n"), (10, 7, "n"), (10, 8, "n"), (10, 9, "n")],
    # bear: dark gap under the snout
    "bear": [(11, 7, "g"), (11, 8, "g")],
    # scientists share one face: the mouth row grows downward
    "biologist": [(8, 7, "m"), (8, 8, "m")],
    "geneticist": [(8, 7, "m"), (8, 8, "m")],
    "chemist": [(8, 7, "m"), (8, 8, "m")],
    "clinician": [(8, 7, "m"), (8, 8, "m")],
    "clerk": [(8, 7, "m"), (8, 8, "m")],
}


def with_mouth_open(rows: list[str], patch: list[tuple[int, int, str]]) -> list[str]:
    grid = [list(r.ljust(16, ".")[:16]) for r in rows]
    for r, c, ch in patch:
        if r < len(grid):
            grid[r][c] = ch
    return ["".join(r) for r in grid]


SPRITES: dict[str, tuple[list[str], dict[str, str]]] = {
    "judge": ([
        "................",
        "..k..........k..",
        "..kk........kk..",
        "..kbkkkkkkkkbk..",
        "..kbbbbbbbbbbk..",
        ".kbwwwbbbbwwwbk.",
        ".kbwkwbyybwkwbk.",
        ".kbwwwbyybwwwbk.",
        ".kbbbbbyybbbbbk.",
        ".kRRRRbbbbRRRRk.",
        ".kRRRRRwwRRRRRk.",
        ".kRRRRRwwRRRRRk.",
        ".kRRRRRwwRRRRRk.",
        ".kRRRRRRRRRRRRk.",
        "..kkkkkkkkkkkk..",
        "................",
    ], {"b": "#8b6b4e", "w": "#f2ecdc", "y": "#ffd23f", "R": "#2d2640"}),
    "bull": ([
        "................",
        ".h............h.",
        ".hh..........hh.",
        "..hhkkkkkkkkhh..",
        "...kbbbbbbbbk...",
        "..kbbbbbbbbbbk..",
        "..kbwkbbbbkwbk..",
        "..kbbbbbbbbbbk..",
        "..kbbppppppbbk..",
        "..kbpnppppnpbk..",
        "...kbppppppbk...",
        "..kSSSSttSSSSk..",
        ".kSSSSSttSSSSSk.",
        ".kSSSSSttSSSSSk.",
        ".kSSSSSSSSSSSSk.",
        "..kkkkkkkkkkkk..",
    ], {"h": "#f2e2c4", "b": "#4cc9f0", "p": "#a7e8f8", "n": "#120f1c", "w": "#ffffff", "S": "#1f2a4a", "t": "#ffd23f"}),
    "bear": ([
        "................",
        "..kk........kk..",
        ".koak......kaok.",
        ".kookkkkkkkkook.",
        "..kooooooooook..",
        "..kgggoooogggk..",
        "..kgwgkkkkgwgk..",
        "..kgggoooogggk..",
        "..kooooooooook..",
        "..koooommooook..",
        "..kooommmmoook..",
        "...koommmmook...",
        "..kSSSSttSSSSk..",
        ".kSSSSSttSSSSSk.",
        ".kSSSSSSSSSSSSk.",
        "..kkkkkkkkkkkk..",
    ], {"o": "#ff9f43", "a": "#ffd3a8", "g": "#3a2f4a", "w": "#cfe8ff", "m": "#ffd3a8", "S": "#5a2b3c", "t": "#f2ecdc"}),
    "biologist": (SCI, {"h": "#3b2a1a", "f": "#f1c27d", "m": "#c97b5a", "W": "#f2ecdc", "c": "#8ee08e"}),
    "geneticist": (SCI, {"h": "#b388ff", "f": "#8d5524", "m": "#5e3517", "W": "#f2ecdc", "c": "#b388ff"}),
    "chemist": (GOGGLES, {"h": "#e8e8e8", "f": "#e0ac69", "m": "#a66a3f", "W": "#f2ecdc", "c": "#ff6b81", "G": "#4cc9f0"}),
    "clerk": ([
        "................",
        ".....kkkkkk.....",
        "....khhhhhhk....",
        "...khhhhhhhhk...",
        "...kffffffffk...",
        "...kfkffffGGk...",
        "...kffffffffk...",
        "....kffmmffk....",
        ".....kffffk.....",
        "...kRRRRRRRRk...",
        "..kRRRRwwRRRRk..",
        "..kRRRwwwwRRRk..",
        "..kRRRRwwRRRRk..",
        "..kRRRRRRRRRRk..",
        "...kkkkkkkkkk...",
        "................",
    ], {"h": "#c9c4d6", "f": "#e8c49a", "m": "#a8655a", "R": "#2f2a4d", "w": "#f2ecdc", "G": "#ffd23f"}),
    "clinician": (SCI, {"h": "#1a1a1a", "f": "#c68642", "m": "#7a4a26", "W": "#5fb3a5", "c": "#2a6f66"}),
}


def _rgba(hex_: str) -> bytes:
    h = hex_.lstrip("#")
    return bytes(int(h[i:i + 2], 16) for i in (0, 2, 4)) + b"\xff"


def render(rows: list[str], palette: dict[str, str], scale: int = 1) -> bytes:
    """16x16 PNG, optionally upscaled with nearest-neighbour."""
    pal = {"k": OUTLINE, **palette}
    raw = b""
    for row in rows:
        row = row.ljust(16, ".")[:16]
        line = b"".join((b"\x00\x00\x00\x00" if ch == "." else _rgba(pal[ch])) * scale for ch in row)
        raw += (b"\x00" + line) * scale

    def chunk(kind: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)

    ihdr = struct.pack(">IIBBBBB", 16 * scale, len(rows) * scale, 8, 6, 0, 0, 0)  # 8-bit RGBA
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")


if __name__ == "__main__":
    out = Path(__file__).parent / "sprites"
    out.mkdir(parents=True, exist_ok=True)
    for who, (rows, palette) in SPRITES.items():
        (out / f"{who}.png").write_bytes(render(rows, palette))
        talking = with_mouth_open(rows, TALK[who])
        (out / f"{who}-talk.png").write_bytes(render(talking, palette))
        print(f"wrote {who}.png and {who}-talk.png")
