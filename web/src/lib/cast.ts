import type { Category } from "./types";

export type Who = "judge" | "clerk" | "bull" | "bear" | "biologist" | "geneticist" | "chemist" | "clinician";

export interface CastMember {
  name: string;
  role: string;
  color: string;
  /** Spotlight: left edge (px, stage coordinates) and cone height. */
  spot: { left: number; h: number };
  /** Which way the thought bubble opens. Characters high on the stage open
   *  downward, or the bubble is clipped by the top of the scene. */
  bubble: "above" | "below";
}

/** Playback rate for the dialogue blip, so each character sounds different. */
export const VOICE: Record<Who, number> = {
  judge: 0.72,
  clerk: 1.0,
  bull: 0.88,
  bear: 0.8,
  biologist: 1.18,
  geneticist: 1.06,
  chemist: 1.26,
  clinician: 0.98,
};

export const CAST: Record<Who, CastMember> = {
  // The bench sits on the dais at the back, so both cones reach further down
  // the stage than the advocates' do. Cone centres: judge 472, clerk 612.
  judge: { name: "Judge Owl", role: "Presiding", color: "var(--judge)", spot: { left: 362, h: 232 }, bubble: "below" },
  clerk: { name: "The Clerk", role: "Impartial", color: "var(--clerk)", spot: { left: 502, h: 232 }, bubble: "below" },
  bull: { name: "The Bull", role: "For", color: "var(--bull)", bubble: "above", spot: { left: 50, h: 320 } },
  bear: { name: "The Bear", role: "Against", color: "var(--bear)", bubble: "above", spot: { left: 674, h: 320 } },
  // witness stand: left 292, four 90px seats → seat centres 337, 427, 517, 607
  biologist: { name: "Biologist", role: "Witness", color: "var(--witness)", bubble: "above", spot: { left: 227, h: 360 } },
  geneticist: { name: "Geneticist", role: "Witness", color: "var(--witness)", bubble: "above", spot: { left: 317, h: 360 } },
  chemist: { name: "Chemist", role: "Witness", color: "var(--witness)", bubble: "above", spot: { left: 407, h: 360 } },
  clinician: { name: "Clinician", role: "Witness", color: "var(--witness)", bubble: "above", spot: { left: 497, h: 360 } },
};

export const CATEGORY_COLOR: Record<Category, string> = {
  biology: "#f2c27d",
  genetics: "#b388ff",
  chemistry: "#7fdbca",
  clinical: "#f2ecdc",
  safety: "#ff6b81",
  attention: "#8aa0c8",
};
