"use client";

import { CAST } from "@/lib/cast";
import { MODES, ROLE_NOTE, type ModeId } from "@/lib/modes";
import { Sprite } from "./Sprite";
import { Starfield } from "./Starfield";
import { Hud } from "./Stage";

/**
 * The help page: what each mode does, who is in the room, and what the verdict
 * is and is not. Reached from the front door and from every lobby.
 */
export function Help({ onBack, onOpen }: { onBack: () => void; onOpen: (mode: ModeId) => void }) {
  return (
    <div style={{ height: 800, display: "flex", flexDirection: "column", position: "relative" }}>
      <Starfield count={70} seed={9} />
      <Hud
        phase="How it works"
        title="THE RULES OF THE COURT"
        right={<button type="button" className="chip" onClick={onBack} style={{ fontSize: 18 }}>← Back</button>}
      />

      <div className="pixel-scroll" style={{ position: "relative", flex: 1, minHeight: 0, padding: 20 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 16, maxWidth: 1180, margin: "0 auto" }}>
          <section className="panel" style={{ padding: 18, display: "flex", flexDirection: "column", gap: 10 }}>
            <h2 className="pixel" style={{ margin: 0, fontSize: 13, color: "var(--judge)" }}>What this is</h2>
            <p style={{ margin: 0, fontSize: 21, lineHeight: "25px" }}>
              A drug target is a protein you try to change with a medicine. Deciding whether to start a programme
              against one takes months of reading and argument. This is that argument, run by AI agents with
              deliberately opposed jobs, in about a minute.
            </p>
            <p className="muted" style={{ margin: 0, fontSize: 20, lineHeight: "24px" }}>
              The rule that makes it worth watching: <strong style={{ color: "var(--text)" }}>no agent writes
              evidence</strong>. Every exhibit is fetched from a public database by code and given a number.
              Agents may only cite those numbers, and a clerk checks each citation against the exhibit it points
              at. When an agent stretches a fact, you see it struck down.
            </p>
          </section>

          <section style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <h2 className="pixel" style={{ margin: 0, fontSize: 13 }}>The four modes</h2>
            {MODES.map((m) => (
              <article key={m.id} className="panel" style={{ padding: 16, display: "flex", gap: 16, opacity: m.ready ? 1 : 0.75 }}>
                <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 8 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <span className="pixel" style={{ fontSize: 12, color: m.ready ? "var(--judge)" : "var(--muted)" }}>{m.title}</span>
                    {!m.ready && (
                      <span className="pixel" style={{ fontSize: 8, color: "var(--ink)", background: "var(--muted)", padding: "4px 6px" }}>Locked</span>
                    )}
                  </div>
                  <p style={{ margin: 0, fontSize: 20, lineHeight: "24px" }}>{m.about}</p>
                  <p className="muted" style={{ margin: 0, fontSize: 19, lineHeight: "22px" }}>
                    <strong style={{ color: "var(--text)" }}>You give it:</strong> {m.input}{" "}
                    <strong style={{ color: "var(--text)" }}>You get:</strong> {m.output}
                  </p>
                  {m.locked && (
                    <p className="muted" style={{ margin: 0, fontSize: 19, lineHeight: "22px", color: "var(--bear)" }}>
                      Why it is locked: {m.locked}
                    </p>
                  )}
                </div>
                {m.ready && (
                  <button type="button" className="btn btn-ghost" onClick={() => onOpen(m.id)} style={{ alignSelf: "center", whiteSpace: "nowrap" }}>
                    Open ▶
                  </button>
                )}
              </article>
            ))}
          </section>

          <section className="panel" style={{ padding: 18, display: "flex", flexDirection: "column", gap: 14 }}>
            <h2 className="pixel" style={{ margin: 0, fontSize: 13 }}>Who is in the room</h2>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 14 }}>
              {(Object.keys(CAST) as (keyof typeof CAST)[]).map((who) => (
                <div key={who} style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
                  <Sprite who={who} px={3} />
                  <div style={{ minWidth: 0 }}>
                    <span className="pixel" style={{ fontSize: 10, color: CAST[who].color }}>{CAST[who].name}</span>
                    <p className="muted" style={{ margin: "4px 0 0", fontSize: 19, lineHeight: "22px" }}>{ROLE_NOTE[who]}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="panel" style={{ padding: 18, display: "flex", flexDirection: "column", gap: 10 }}>
            <h2 className="pixel" style={{ margin: 0, fontSize: 13 }}>Where the evidence comes from</h2>
            <p className="muted" style={{ margin: 0, fontSize: 20, lineHeight: "24px" }}>
              <strong style={{ color: "var(--text)" }}>Open Targets</strong> for target biology, human genetics,
              tractability, safety liabilities and drugs in development.{" "}
              <strong style={{ color: "var(--text)" }}>ChEMBL</strong> for medicinal chemistry.{" "}
              <strong style={{ color: "var(--text)" }}>ClinicalTrials.gov</strong> for human studies and why they
              stopped. If a source is unreachable, the gap is entered into evidence rather than hidden, so the
              agents argue about a missing record instead of inventing one.
            </p>
          </section>

          <section className="panel" style={{ padding: 18, display: "flex", flexDirection: "column", gap: 10, borderColor: "var(--bear)" }}>
            <h2 className="pixel" style={{ margin: 0, fontSize: 13, color: "var(--bear)" }}>What a verdict is not</h2>
            <p style={{ margin: 0, fontSize: 20, lineHeight: "24px" }}>
              It is one reading of the public record by language models, not a prediction and not advice. Run the
              same case twice and the verdict can differ, because the debate differs. Treat it as a structured
              argument you can check — every claim carries the exhibit it rests on, and the exhibits link out to
              the databases they came from.
            </p>
            <p className="muted" style={{ margin: 0, fontSize: 19, lineHeight: "22px" }}>
              Trials you finish are saved in this browser so you can replay them. There are no accounts: clearing
              your browser data clears your history, and it does not follow you to another device. The courtroom is
              one fixed-size scene, so it needs a desktop or laptop screen.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
