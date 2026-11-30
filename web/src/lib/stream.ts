import type { TrialState } from "./types";

export interface TrialRequest {
  target: string;
  disease?: string;
  rounds: number;
  accessCode?: string;
  /** The target came off the neglect docket: the server re-runs the screen and
   *  puts its finding into evidence. A flag only — no numbers are sent. */
  fromScreen?: boolean;
}

type Event = { type: string; [k: string]: unknown };

/** Apply one server-sent pipeline event to the trial state (pure). */
export function applyEvent(s: TrialState, ev: Event): TrialState {
  switch (ev.type) {
    case "phase":
      return { ...s, phase: ev.phase as TrialState["phase"] };
    case "log":
      return { ...s, logs: [...s.logs, String(ev.text)] };
    case "case":
      return { ...s, case: ev.case as TrialState["case"], evidence: ev.evidence as TrialState["evidence"] };
    case "investigating":
      return { ...s, investigating: [...s.investigating, ev.agent as TrialState["investigating"][number]] };
    case "report":
      return {
        ...s,
        investigating: s.investigating.filter((a) => a !== ev.agent),
        reports: { ...s.reports, [ev.agent as string]: ev.report },
        logs: [...s.logs, `${ev.title}: report filed`],
      };
    case "warning":
      return { ...s, warnings: [...s.warnings, ev.warning as TrialState["warnings"][number]] };
    case "turn":
      return { ...s, turns: [...s.turns, ev.turn as TrialState["turns"][number]] };
    case "verdict": {
      const run = ev.run as NonNullable<TrialState["run"]>;
      return { ...s, phase: "done", run, verdict: run.verdict, warnings: run.warnings };
    }
    case "error":
      return { ...s, error: String(ev.message) };
    default:
      return s;
  }
}

/** POST the case and call `onEvent` for every server-sent event until the stream ends. */
export async function streamTrial(req: TrialRequest, onEvent: (ev: Event) => void, signal?: AbortSignal) {
  const res = await fetch("/api/trial", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(req),
    signal,
  });
  if (!res.ok || !res.body) {
    let msg = `Server error ${res.status}`;
    try {
      const body = await res.json();
      msg = typeof body.detail === "string" ? body.detail : body.detail?.[0]?.msg ?? msg;
    } catch {}
    throw new Error(msg);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let idx;
    while ((idx = buffer.indexOf("\n\n")) >= 0) {
      const chunk = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 2);
      const data = chunk.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).join("\n");
      if (data) onEvent(JSON.parse(data));
    }
  }
}
