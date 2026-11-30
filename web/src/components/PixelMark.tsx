import type { StampKind } from "@/lib/beats";
import { Bitmap } from "./Bitmap";

/**
 * The ruling marks, drawn as 8x8 bitmaps.
 *
 * These were font glyphs (✓ ? ✗ !) inside the stamp's label. At stamp size a
 * glyph is an anti-aliased curve sitting in the middle of a pixel-art scene,
 * and it cannot be made bigger without looking like text. Drawn on an 8x8
 * grid, the mark scales to any size and stays blocky.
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
  // Ground given: a flag of surrender. This was a downward arrow, which read
  // as "down" — a loss — rather than as conceding a point.
  concession: [
    ".##.....",
    ".#######",
    ".#######",
    ".#######",
    ".#######",
    ".##.....",
    ".##.....",
    ".##.....",
  ],
  // A gavel: the same square-turned-45-degrees head as the full-size one.
  gavel: [
    "...##...",
    "..####..",
    ".######.",
    "########",
    ".#####..",
    "..#####.",
    "...##.##",
    "......##",
  ],
};

/**
 * One ruling mark in `currentColor`, so it takes the colour of the stamp it
 * sits in. `size` is the rendered pixel width; the grid stays 8x8.
 */
export function PixelMark({ kind, size = 28 }: { kind: StampKind; size?: number }) {
  return <Bitmap rows={GLYPH[kind]} palette={{ "#": "currentColor" }} px={size / 8} />;
}
