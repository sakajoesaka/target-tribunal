import type { Who } from "@/lib/cast";
import { CAST } from "@/lib/cast";

/**
 * A 16x16 pixel-art PNG scaled by an integer factor.
 *
 * With `mouth`, a second mouth-open frame is rendered on top and the two
 * alternate while `talking` is true. Only opacity animates, so a speaking
 * character costs the compositor nothing.
 */
export function Sprite({
  who,
  px = 8,
  decorative = false,
  mouth = false,
  talking = false,
}: {
  who: Who;
  px?: number;
  decorative?: boolean;
  mouth?: boolean;
  talking?: boolean;
}) {
  const size = px * 16;
  const alt = decorative ? "" : CAST[who].name;
  /* eslint-disable @next/next/no-img-element -- 170-byte pixel art; next/image would blur it */
  if (!mouth) {
    return <img className="sprite" src={`/sprites/${who}.png`} width={size} height={size} alt={alt} draggable={false} />;
  }
  return (
    <div className={`mouth${talking ? " talking" : ""}`} style={{ width: size, height: size }}>
      <img className="sprite frame-closed" src={`/sprites/${who}.png`} width={size} height={size} alt={alt} draggable={false} />
      <img className="sprite frame-open" src={`/sprites/${who}-talk.png`} width={size} height={size} alt="" aria-hidden="true" draggable={false} />
    </div>
  );
  /* eslint-enable @next/next/no-img-element */
}
