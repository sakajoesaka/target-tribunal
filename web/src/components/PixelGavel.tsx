import { Bitmap } from "./Bitmap";

/**
 * The gavel and its sound block, as pixel art.
 *
 * Modelled on a reference drawing: the head is a square turned 45 degrees,
 * the handle a 45-degree bar leaving its lower-right edge, and the block is a
 * separate stepped slab. The earlier version was two CSS boxes with a
 * `rotate()` on them, which gave soft grey diagonals in the middle of a
 * pixel-art scene and did not read as a gavel at all.
 *
 * `o` outline · `l` lit face · `h` mid · `d` shadowed face.
 */
const WOOD = {
  o: "#120f1c", // --outline
  l: "#a8683a", // --wood-hi
  h: "#7a4826", // --wood
  d: "#4a2a14", // --wood-lo
};

const GAVEL = [
  ".........o..............",
  "........olo.............",
  ".......olllo............",
  "......olllllo...........",
  ".....ollllllho..........",
  "....ollllllhhho.........",
  "...ollllllhhhhho........",
  "..ollllllhhhhhddo.......",
  ".ollllllhhhhhddddo......",
  "ollllllhhhhhddddddo.....",
  ".ollllhhhhhddddddo......",
  "..ollhhhhhddddddo.......",
  "...ohhhhhddddddo........",
  "....ohhhdddddddo........",
  ".....ohddddddlhdo.......",
  "......odddddoolhdo......",
  ".......odddo..olhdo.....",
  "........odo....olhdo....",
  ".........o......olhdo...",
  ".................olhdo..",
  "..................olhdo.",
  "...................olhdo",
  "....................olho",
  ".....................olo",
] as const;

const BLOCK = [
  "...oooooooooooo...",
  "..ollllllllllllo..",
  ".ollllllllllllllo.",
  "ohhhhhhhhhhhhhhhho",
  "ohhhhhhhhhhhhhhhho",
  "oddddddddddddddddo",
  ".oddddddddddddddo.",
  "..oooooooooooooo..",
] as const;

/** The gavel alone. It is rotated by its caller, around the handle's end. */
export function PixelGavel({ px = 4, style }: { px?: number; style?: React.CSSProperties }) {
  return <Bitmap rows={GAVEL} palette={WOOD} px={px} style={style} />;
}

/** The block it lands on. */
export function PixelBlock({ px = 4, style }: { px?: number; style?: React.CSSProperties }) {
  return <Bitmap rows={BLOCK} palette={WOOD} px={px} style={style} />;
}
