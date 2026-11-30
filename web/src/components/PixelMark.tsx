import type { StampKind } from "@/lib/beats";

/**
 * The ruling marks, drawn as 8x8 bitmaps.
 *
 * These were font glyphs (✓ ? ✗ !) inside the stamp's label. At stamp size a
 * glyph is an anti-aliased curve sitting in the middle of a pixel-art scene,
 * and it cannot be made bigger without looking like text. Drawn on an 8x8 grid
 * with `crispEdges`, the mark scales to any size and stays blocky.
 *
 * One string per row; `#` is a filled pixel. Edit the pictures, not the code.
 */
const GLYPH: Record<StampKind, string[]> = {
  verified: [
    "........",
    "......##",
    ".....##.",
    "....##..",
    "##..##..",
    ".####...",
    "..##....",
    "........",
  ],
  uncited: [
    "..####..",
    ".##..##.",
    "##....##",
    "....##..",
    "...##...",
    "...##...",
    "........",
    "...##...",
  ],
  struck: [
    "##....##",
    "###..###",
    ".######.",
    "...##...",
    ".######.",
    "###..###",
    "##....##",
    "........",
  ],
  challenged: [
    "##....##",
    "###..###",
    ".######.",
    "...##...",
    ".######.",
    "###..###",
    "##....##",
    "........",
  ],
  overstated: [
    "..####..",
    "..####..",
    "..####..",
    "..####..",
    "...##...",
    "........",
    "..####..",
    "..####..",
  ],
  // ground given: an arrow pointing down
  concession: [
    "...##...",
    "...##...",
    "...##...",
    "...##...",
    "######..",
    ".####...",
    "..##....",
    "........",
  ],
  // the gavel: head top-right, handle running down to the left
  gavel: [
    "..######",
    "..######",
    "..######",
    "....##..",
    "...##...",
    "..##....",
    ".##.....",
    "##......",
  ],
};

/**
 * One ruling mark in `currentColor`, so it takes the colour of the stamp it
 * sits in. `size` is the rendered pixel width; the grid stays 8x8.
 */
export function PixelMark({ kind, size = 28 }: { kind: StampKind; size?: number }) {
  const rows = GLYPH[kind];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 8 8"
      shapeRendering="crispEdges"
      aria-hidden="true"
      style={{ display: "block", flex: "none" }}
    >
      {rows.flatMap((row, y) =>
        [...row].map((cell, x) =>
          cell === "#" ? <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill="currentColor" /> : null,
        ),
      )}
    </svg>
  );
}
