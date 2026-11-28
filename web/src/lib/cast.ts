import type { Category } from "./types";

export type Who = "judge" | "bull" | "bear" | "biologist" | "geneticist" | "chemist" | "clinician";

export interface CastMember {
  name: string;
  role: string;
  color: string;
  /** Spotlight: left edge (px, stage coordinates) and cone height. */
  spot: { left: number; h: number };
}

export const CAST: Record<Who, CastMember> = {
  judge: { name: "Judge Owl", role: "Presiding", color: "var(--judge)", spot: { left: 362, h: 160 } },
  bull: { name: "The Bull", role: "For", color: "var(--bull)", spot: { left: 50, h: 320 } },
  bear: { name: "The Bear", role: "Against", color: "var(--bear)", spot: { left: 674, h: 320 } },
  biologist: { name: "Biologist", role: "Witness", color: "var(--witness)", spot: { left: 242, h: 360 } },
  geneticist: { name: "Geneticist", role: "Witness", color: "var(--witness)", spot: { left: 322, h: 360 } },
  chemist: { name: "Chemist", role: "Witness", color: "var(--witness)", spot: { left: 402, h: 360 } },
  clinician: { name: "Clinician", role: "Witness", color: "var(--witness)", spot: { left: 482, h: 360 } },
};

export const CATEGORY_COLOR: Record<Category, string> = {
  biology: "#f2c27d",
  genetics: "#b388ff",
  chemistry: "#7fdbca",
  clinical: "#f2ecdc",
  safety: "#ff6b81",
};
