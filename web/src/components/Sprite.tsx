import type { Who } from "@/lib/cast";
import { CAST } from "@/lib/cast";

/** A 16x16 pixel-art PNG scaled by an integer factor. One element per character. */
export function Sprite({ who, px = 8, decorative = false }: { who: Who; px?: number; decorative?: boolean }) {
  const size = px * 16;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- 170-byte pixel art; next/image optimisation would blur it
    <img
      className="sprite"
      src={`/sprites/${who}.png`}
      width={size}
      height={size}
      alt={decorative ? "" : CAST[who].name}
      draggable={false}
    />
  );
}
