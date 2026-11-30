"use client";

import { useEffect } from "react";
import { play } from "@/lib/audio";
import { PixelBlock, PixelGavel } from "./PixelGavel";

/** How long the whole sweep lasts; must match the curtain keyframes in globals.css. */
const MS = 1500;
/** When the two halves meet in the middle — the moment the gavel lands. */
const STRIKE_MS = 430;

/**
 * The sweep into the courtroom: two halves of the room close over the screen,
 * a gavel strikes, the plaque reads COURT IN SESSION, and they part again on
 * the scene. It covers the screen while React swaps pages, so the courtroom is
 * never seen half-built.
 *
 * It calls `onDone` when it has finished, and removes itself immediately for a
 * reader who has asked for reduced motion.
 */
export function CourtInSession({ onDone }: { onDone: () => void }) {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      onDone();
      return;
    }
    const strike = setTimeout(() => play("gavel", { gain: 1 }), STRIKE_MS);
    const end = setTimeout(onDone, MS);
    return () => {
      clearTimeout(strike);
      clearTimeout(end);
    };
  }, [onDone]);

  return (
    // Swallows clicks for its 1.5s, so a stray double-click on "Enter
    // courtroom" cannot advance the first line of dialogue unseen.
    <div className="curtain" role="status" aria-label="Court in session">
      <div className="curtain-half curtain-left" aria-hidden="true" />
      <div className="curtain-half curtain-right" aria-hidden="true" />
      <div className="curtain-sign" aria-hidden="true">
        <div className="curtain-strike">
          <PixelBlock px={5} style={{ position: "absolute", left: 55, top: 101 }} />
          {/* rotated about the handle's end, where a hand would hold it */}
          <div className="curtain-gavel">
            <PixelGavel px={5} />
          </div>
        </div>
        <span className="pixel curtain-words">Court in session</span>
      </div>
    </div>
  );
}
