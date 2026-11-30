/**
 * The four case types, described once and read by the front door, each mode's
 * lobby, and the help page — so a mode cannot say one thing in one place and
 * something else in another.
 */

import type { Who } from "./cast";

export type ModeId = "target" | "neglected" | "repurpose" | "postmortem";

export interface Mode {
  id: ModeId;
  title: string;
  /** One line, for the front-door card. */
  desc: string;
  /** What you give it, and what comes back. Shown in the lobby and in help. */
  input: string;
  output: string;
  /** The longer explanation, for the help page. */
  about: string;
  /** Numbered steps, shown in the lobby so nobody starts a trial blind. */
  steps: string[];
  /** Who sits in the room. Empty for a mode that is not built yet. */
  cast: Who[];
  ready: boolean;
  /** A recorded trial exists for this mode and can be watched without quota. */
  recording?: { path: string; label: string; note: string };
  /** Why it is locked, said plainly rather than "coming soon". */
  locked?: string;
}

export const MODES: Mode[] = [
  {
    id: "target",
    title: "Target on trial",
    desc: "A gene + a disease. Should we start a program?",
    input: "A gene symbol and, optionally, a disease.",
    output: "A verdict of pursue, watch or kill, with a six-part scorecard.",
    about:
      "The original case. Four investigators each read one slice of the evidence — biology, human " +
      "genetics, chemistry, clinical history — and file a report. The Bull then argues that a company " +
      "should start a discovery programme and the Bear argues that it should not. The Clerk checks " +
      "every cited claim against the exact exhibit it cites, and the Judge rules on what survives.",
    steps: [
      "You name a gene and a disease.",
      "Open Targets, ChEMBL and ClinicalTrials.gov are queried, and each record becomes a numbered exhibit. No AI writes evidence.",
      "Four investigators report, then the Bull and the Bear debate for the rounds you chose.",
      "The Clerk fact-checks each cited claim; the Judge delivers a verdict and a scorecard.",
    ],
    cast: ["judge", "clerk", "bull", "bear", "biologist", "geneticist", "chemist", "clinician"],
    ready: true,
    recording: {
      path: "/demo/pcsk9.json",
      label: "Watch a recorded trial: PCSK9",
      note: "A real saved run, replayed from disk. No AI quota, works offline, identical to a live trial.",
    },
  },
  {
    id: "neglected",
    title: "Neglected targets",
    desc: "A disease area. Strong genetics, few programs.",
    input: "A disease with human genetics behind it.",
    output: "A docket of that disease's targets in three piles, any of which you can put on trial.",
    about:
      "Instead of judging a target you already have in mind, this screens a whole disease and finds the " +
      "ones nobody is working on. Neglect is strong evidence with little attention: the association score " +
      "Open Targets gives a target, times how little has been written about it. The result is split into " +
      "targets nothing explains the neglect of, targets with a visible reason for it, and targets already " +
      "in development. Sending one to trial carries its docket row into evidence, so the court argues " +
      "about whether the neglect was earned rather than rediscovering the biology.",
    steps: [
      "You name a disease.",
      "Its top 50 associated targets are ranked by evidence x (1 - attention). This is arithmetic over one database: no AI, no quota.",
      "The docket shows three piles, with every number each ranking rests on.",
      "Pick a target and the full tribunal runs on it, briefed on why it was overlooked.",
    ],
    cast: ["judge", "clerk", "bull", "bear", "biologist", "geneticist", "chemist", "clinician"],
    ready: true,
  },
  {
    id: "repurpose",
    title: "Repurpose a drug",
    desc: "An approved drug. What else could it treat?",
    input: "An approved drug.",
    output: "A ranked set of new indications, each argued on its own.",
    about:
      "Take a drug that already works in humans and ask what else its mechanism should treat. Safety and " +
      "pharmacokinetics are largely known, which changes the whole argument: the question stops being " +
      "'can we drug it' and becomes 'does this mechanism matter in that disease, and is there room left'. " +
      "An approved or active phase 3 pairing is filtered out before any trial starts — if someone is " +
      "already doing it, there is nothing to decide. The interesting cases are the failed phase 3 and the " +
      "stalled phase 2.",
    steps: [],
    cast: [],
    ready: false,
    locked:
      "Designed, not built. It needs a different bench — a pharmacologist and a toxicologist rather than a " +
      "medicinal chemist — and the cast is still hardcoded for one mode.",
  },
  {
    id: "postmortem",
    title: "Trial post-mortem",
    desc: "A failed trial. Why did it fail?",
    input: "A clinical trial that failed.",
    output: "A ruling on what actually went wrong, and whether the mechanism is dead.",
    about:
      "A trial failing is not the same as a mechanism failing. Dose, endpoint, population, enrolment and " +
      "money all end trials. This mode would argue the distinction out: the Bear holding that the biology " +
      "is refuted, the Bull holding that the trial was simply run badly, on the public record of what the " +
      "trial actually measured.",
    steps: [],
    cast: [],
    ready: false,
    locked:
      "Not built. It needs trial-level evidence — protocols, endpoints and amendments — which the current " +
      "evidence layer does not gather.",
  },
];

export const MODE = Object.fromEntries(MODES.map((m) => [m.id, m])) as Record<ModeId, Mode>;

/** What each character does, in the one line a newcomer actually needs. */
export const ROLE_NOTE: Record<Who, string> = {
  judge: "Hears the whole case and rules: pursue, watch or kill. Scores six dimensions before deciding.",
  clerk: "Takes no side. Checks every cited claim against the exact exhibit cited, and rules it supported, overstated or unsupported.",
  bull: "Argues the programme should start. Rewarded for conceding points it cannot answer, punished for spin.",
  bear: "Argues it should not. Hunts weak genetics, safety liabilities, failed trials and crowded fields.",
  biologist: "What the protein does, where, and whether touching it is safe. Reads biology and safety exhibits only.",
  geneticist: "Whether human genetics says the target causes the disease. Reads genetics exhibits only.",
  chemist: "Whether a drug can be made against it, in any modality. Reads chemistry exhibits only.",
  clinician: "What has happened in humans, what was stopped and why, and how crowded the field is.",
};

/** The same roles in a few words, for the lineup in a lobby where space is tight. */
export const ROLE_SHORT: Record<Who, string> = {
  judge: "Rules: pursue, watch or kill.",
  clerk: "Checks every citation. Takes no side.",
  bull: "Argues the programme should start.",
  bear: "Argues it should not.",
  biologist: "What it does, and is it safe to touch.",
  geneticist: "Do human genes say it causes this.",
  chemist: "Can a drug be made against it.",
  clinician: "What happened in humans, and why.",
};
