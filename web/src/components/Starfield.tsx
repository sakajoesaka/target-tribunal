import { memo, type CSSProperties } from "react";

/** Deterministic pseudo-random numbers, so server and client render the same stars. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

/**
 * Animated night sky: twinkling pixel stars on two layers drifting at different
 * speeds (parallax), plus an occasional shooting star. Every animation is
 * transform or opacity only, so it costs almost nothing per frame.
 */
export const Starfield = memo(function Starfield({ count = 60, seed = 1, shooting = true }: { count?: number; seed?: number; shooting?: boolean }) {
  const r = rng(seed);
  const stars = Array.from({ length: count }, (_, i) => {
    const big = r() < 0.15;
    return {
      key: i,
      layer: i % 2,
      style: {
        left: `${(r() * 100).toFixed(2)}%`,
        top: `${(r() * 100).toFixed(2)}%`,
        width: big ? 4 : 2,
        height: big ? 4 : 2,
        background: r() < 0.2 ? "#ffe9a8" : r() < 0.4 ? "#b9d7ff" : "#f2ecdc",
        animationDelay: `${(-r() * 6).toFixed(2)}s`,
        animationDuration: `${(2.5 + r() * 4).toFixed(2)}s`,
      } as CSSProperties,
    };
  });
  return (
    <div className="starfield" aria-hidden="true">
      {[0, 1].map((layer) => (
        <div key={layer} className={`star-layer star-layer-${layer}`}>
          {/* each layer is duplicated side by side so the drift loops seamlessly */}
          {[0, 1].map((copy) => (
            <div key={copy} className="star-tile" style={{ left: `${copy * 100}%` }}>
              {stars.filter((s) => s.layer === layer).map((s) => <span key={s.key} className="twinkle" style={s.style} />)}
            </div>
          ))}
        </div>
      ))}
      {shooting && <span className="shooting-star" />}
    </div>
  );
});
