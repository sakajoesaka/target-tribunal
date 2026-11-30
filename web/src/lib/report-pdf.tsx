/**
 * The downloadable case report: a formal, printable document rather than a
 * picture of the game. Modelled on scientific and institutional report
 * practice — serif prose, sans-serif structure, numbered sections, ruled
 * tables, a contents page and a running header.
 *
 * Only PDF core fonts are used (Helvetica/Times), so nothing is fetched at
 * render time and the file opens identically everywhere.
 *
 * Loaded on demand from the verdict screen, so it never slows down the game.
 */

import { Document, Font, Link, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { CheckedClaim, Evidence, Point, Run, Scorecard } from "./types";

Font.registerHyphenationCallback((word) => [word]); // never break words across lines

const C = {
  ink: "#101722",
  body: "#2b3444",
  muted: "#6a7686",
  faint: "#9aa3b0",
  rule: "#d7dde5",
  hair: "#eceff3",
  accent: "#1f4e79",
  tint: "#f5f7fa",
  good: "#1f7a44",
  mid: "#9a6b00",
  bad: "#b3261e",
  bull: "#1f5fb4",
  bear: "#a85a0b",
};

const DECISION = {
  pursue: { label: "PURSUE", color: C.good, gloss: "Start the programme" },
  watch: { label: "WATCH", color: C.mid, gloss: "Hold pending new evidence" },
  kill: { label: "KILL", color: C.bad, gloss: "Do not start the programme" },
};

const SCORES: [keyof Scorecard, string][] = [
  ["genetic_evidence", "Genetic evidence"],
  ["biology_and_mechanism", "Biology and mechanism"],
  ["tractability", "Tractability"],
  ["safety", "Safety"],
  ["clinical_precedent", "Clinical precedent"],
  ["differentiation", "Differentiation"],
];
const SCORE_WORD = ["", "Very weak", "Weak", "Moderate", "Strong", "Excellent"];

const INVESTIGATOR: Record<string, string> = {
  biologist: "Target biologist",
  geneticist: "Human geneticist",
  chemist: "Medicinal chemist",
  clinician: "Clinical development analyst",
};

const CATEGORY_LABEL: Record<Evidence["category"], string> = {
  biology: "Biology",
  genetics: "Genetics",
  chemistry: "Chemistry",
  clinical: "Clinical",
  safety: "Safety",
  attention: "Attention",
};

const s = StyleSheet.create({
  // No lineHeight here: inheriting it onto `fixed` page chrome makes react-pdf
  // drop the footer's dynamic page number. Text styles set their own leading.
  page: {
    backgroundColor: "#ffffff",
    color: C.body,
    fontFamily: "Times-Roman",
    fontSize: 10,
    paddingVertical: 38,
    paddingHorizontal: 56,
  },
  cover: {
    backgroundColor: "#ffffff",
    color: C.body,
    fontFamily: "Times-Roman",
    paddingTop: 0,
    paddingBottom: 54,
    paddingHorizontal: 56,
  },

  header: {
    flexDirection: "row", justifyContent: "space-between",
    borderBottomWidth: 0.75, borderBottomColor: C.rule, paddingBottom: 6, marginBottom: 20,
  },
  headerText: { fontFamily: "Helvetica", fontSize: 7.5, lineHeight: 1.2, color: C.faint, letterSpacing: 0.8 },
  footer: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end",
    borderTopWidth: 0.75, borderTopColor: C.rule, paddingTop: 6, marginTop: 18,
  },
  footerText: { fontFamily: "Helvetica", fontSize: 7, lineHeight: 1.3, color: C.faint },

  eyebrow: { fontFamily: "Helvetica-Bold", fontSize: 8, letterSpacing: 1.6, color: C.accent },
  h1: { fontFamily: "Helvetica-Bold", fontSize: 30, color: C.ink, lineHeight: 1.15 },
  h2: { fontFamily: "Helvetica-Bold", fontSize: 13, color: C.ink, lineHeight: 1.3 },
  h3: { fontFamily: "Helvetica-Bold", fontSize: 9.5, color: C.accent, letterSpacing: 0.3 },
  label: { fontFamily: "Helvetica-Bold", fontSize: 7.5, letterSpacing: 1.1, color: C.muted },
  body: { fontSize: 10, lineHeight: 1.55, color: C.body },
  lead: { fontSize: 12, lineHeight: 1.5, color: C.ink },
  small: { fontFamily: "Helvetica", fontSize: 8, color: C.muted, lineHeight: 1.4 },
  cite: { fontFamily: "Helvetica", fontSize: 7.5, color: C.accent },
  uncited: { fontFamily: "Helvetica-Oblique", fontSize: 7.5, color: C.faint },

  row: { flexDirection: "row" },
});

/* ------------------------------------------------------------------ atoms */

/**
 * Page chrome. Used as a Page `layout` template rather than `fixed` children:
 * the template receives the page number, and its space is reserved by the
 * layout engine so running heads never overlap the content.
 */
function chrome(title: string) {
  return function PageChrome({ children, pageNumber, totalPages }: {
    children: React.ReactNode;
    pageNumber?: number;
    totalPages?: number;
  }) {
    return (
      <>
        <View style={s.header}>
          <Text style={s.headerText}>TARGET TRIBUNAL · CASE REPORT</Text>
          <Text style={s.headerText}>{title.toUpperCase()}</Text>
        </View>
        <View style={{ flexGrow: 1 }}>{children}</View>
        <View style={s.footer}>
          <Text style={[s.footerText, { flex: 1, paddingRight: 14 }]}>
            AI-generated analysis of public data. A research aid, not medical, regulatory or investment advice.
          </Text>
          <Text style={[s.footerText, { width: 46, textAlign: "right" }]}>
            {pageNumber} / {totalPages}
          </Text>
        </View>
      </>
    );
  };
}

function Section({ n, title, intro }: { n: number; title: string; intro?: string }) {
  return (
    <View style={{ marginBottom: 12 }} wrap={false} minPresenceAhead={80}>
      <View style={[s.row, { alignItems: "baseline", borderBottomWidth: 1.5, borderBottomColor: C.accent, paddingBottom: 5 }]}>
        {/* same lineHeight as the title, or the baselines do not line up */}
        <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 13, lineHeight: 1.3, color: C.accent, width: 24 }}>{n}</Text>
        <Text style={s.h2}>{title}</Text>
      </View>
      {intro ? <Text style={[s.small, { marginTop: 6 }]}>{intro}</Text> : null}
    </View>
  );
}

function SubHead({ children }: { children: string }) {
  return <Text style={[s.h3, { marginTop: 12, marginBottom: 5 }]} minPresenceAhead={60}>{children}</Text>;
}

/** Inline exhibit citations, e.g. [GEN-1] [CHEM-2]. */
function Cites({ ids }: { ids: string[] }) {
  if (!ids.length) return <Text style={s.uncited}>  uncited</Text>;
  return <Text style={s.cite}>  {ids.map((i) => `[${i}]`).join(" ")}</Text>;
}

function Bullets({ points, color }: { points: Point[]; color: string }) {
  return (
    <>
      {points.map((p, i) => (
        <View key={i} style={[s.row, { marginBottom: 5 }]} wrap={false}>
          <View style={{ width: 11, paddingTop: 4.5 }}>
            <View style={{ width: 3, height: 3, backgroundColor: color }} />
          </View>
          <Text style={[s.body, { flex: 1 }]}>
            {p.claim}
            <Cites ids={p.evidence_ids} />
          </Text>
        </View>
      ))}
    </>
  );
}

/** The first `n` sentences of a passage, for summaries. */
function firstSentences(text: string, n: number) {
  return (text.match(/[^.!?]+[.!?]+/g) ?? [text]).slice(0, n).join("").trim();
}

/** A horizontal 0–max bar, used for scores and confidence. */
function Bar({ value, max, color, width = 86, height = 7 }: { value: number; max: number; color: string; width?: number; height?: number }) {
  return (
    <View style={{ width, height, backgroundColor: C.hair, borderWidth: 0.5, borderColor: C.rule }}>
      <View style={{ width: (width - 1) * Math.max(0, Math.min(1, value / max)), height: height - 1, backgroundColor: color }} />
    </View>
  );
}

/* ------------------------------------------------------------- the report */

export function ReportDocument({ run }: { run: Run }) {
  const { case: c, evidence, reports } = run.case_file;
  const v = run.verdict;
  const d = DECISION[v.decision];
  const title = `${c.target_symbol} / ${c.disease}`;
  const rounds = Math.max(1, ...run.debate.map((t) => t.round));
  const date = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const decisive = [...new Set(v.decisive_points.flatMap((p) => p.evidence_ids))];
  const counts = (Object.keys(CATEGORY_LABEL) as Evidence["category"][])
    .map((k) => [CATEGORY_LABEL[k], evidence.filter((e) => e.category === k).length] as const)
    .filter(([, n]) => n > 0);
  const ranked = SCORES.map(([k, label]) => [v.scorecard[k], label] as const).sort((a, b) => a[0] - b[0]);
  const invalidCount = run.warnings.reduce((n, w) => n + w.invalid_ids.length, 0);
  const faults: { side: string; round: number; c: CheckedClaim }[] = run.debate.flatMap((t) =>
    (t.checks ?? [])
      .filter((c) => c.verdict !== "supported")
      .map((c) => ({ side: t.agent === "bull" ? "For" : "Against", round: t.round, c })),
  );
  const checked = run.debate.reduce((n, t) => n + (t.checks?.length ?? 0), 0);
  const contents = [
    "Verdict and reasoning",
    "Opposing arguments",
    "Investigator reports",
    "Evidence ledger",
    "Method and limitations",
  ];

  return (
    <Document
      title={`Target Tribunal case report: ${c.target_symbol} for ${c.disease}`}
      author="Target Tribunal"
      subject={`Drug target assessment: ${c.target_symbol} for ${c.disease}`}
      keywords={`${c.target_symbol}, ${c.disease}, drug target, assessment`}
    >
      {/* ------------------------------------------------------------ cover */}
      <Page size="A4" style={s.cover}>
        <View style={{ height: 8, backgroundColor: C.accent, marginHorizontal: -56 }} />

        <View style={[s.row, { justifyContent: "space-between", marginTop: 26 }]}>
          <Text style={s.eyebrow}>TARGET TRIBUNAL</Text>
          <Text style={[s.eyebrow, { color: C.muted }]}>AUTOMATED CASE REPORT</Text>
        </View>

        <View style={{ marginTop: 56 }}>
          <Text style={s.h1}>{c.target_symbol}</Text>
          <Text style={{ fontFamily: "Helvetica", fontSize: 19, color: C.muted, marginTop: 4 }}>for {c.disease}</Text>
          <Text style={[s.small, { marginTop: 10 }]}>{c.target_name} · {c.target_id}</Text>
        </View>

        <View style={{ marginTop: 26, marginBottom: 22, borderBottomWidth: 0.75, borderBottomColor: C.rule }} />

        <Text style={s.label}>QUESTION BEFORE THE COURT</Text>
        <Text style={[s.lead, { marginTop: 7, maxWidth: 430 }]}>
          Should a biotech start a new drug discovery programme that modulates {c.target_symbol} to treat {c.disease}?
        </Text>

        <View style={{ marginTop: 26, borderWidth: 0.75, borderColor: C.rule, borderLeftWidth: 5, borderLeftColor: d.color }}>
          <View style={[s.row, { padding: 16, alignItems: "center" }]}>
            <View style={{ width: 168 }}>
              <Text style={s.label}>VERDICT</Text>
              <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 26, color: d.color, marginTop: 4 }}>{d.label}</Text>
              <Text style={[s.small, { marginTop: 2 }]}>{d.gloss}</Text>
            </View>
            <View style={{ flex: 1, paddingLeft: 18, borderLeftWidth: 0.75, borderLeftColor: C.hair }}>
              <Text style={s.label}>CONFIDENCE</Text>
              <View style={[s.row, { alignItems: "center", marginTop: 6 }]}>
                <Bar value={v.confidence * 100} max={100} color={C.accent} width={150} height={9} />
                <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 11, color: C.ink, marginLeft: 9 }}>
                  {Math.round(v.confidence * 100)}%
                </Text>
              </View>
              <Text style={[s.small, { marginTop: 7 }]}>
                Strongest dimension: {ranked[ranked.length - 1][1].toLowerCase()}.{"\n"}
                Weakest dimension: {ranked[0][1].toLowerCase()}.
              </Text>
            </View>
          </View>
        </View>

        <View style={[s.row, { marginTop: 30 }]}>
          <View style={{ flex: 1.25, paddingRight: 26 }}>
            <Text style={[s.label, { marginBottom: 8 }]}>ABOUT THIS REPORT</Text>
            {([
              ["Date", date],
              ["Evidence", `${evidence.length} exhibits`],
              ["Sources", "Open Targets, ChEMBL, ClinicalTrials.gov"],
              ["Proceedings", `4 investigators · ${rounds} debate round${rounds > 1 ? "s" : ""} · 1 judge`],
              ["Citations", invalidCount ? `${invalidCount} invalid citation${invalidCount > 1 ? "s" : ""} removed` : "All verified against the ledger"],
            ] as const).map(([k, val]) => (
              <View key={k} style={[s.row, { paddingVertical: 4, borderBottomWidth: 0.5, borderBottomColor: C.hair }]}>
                <Text style={{ fontFamily: "Helvetica", fontSize: 8.5, color: C.muted, width: 78 }}>{k}</Text>
                <Text style={{ fontFamily: "Helvetica", fontSize: 8.5, color: C.ink, flex: 1 }}>{val}</Text>
              </View>
            ))}
          </View>
          <View style={{ flex: 1, paddingLeft: 26, borderLeftWidth: 0.75, borderLeftColor: C.hair }}>
            <Text style={[s.label, { marginBottom: 8 }]}>CONTENTS</Text>
            {contents.map((t, i) => (
              <View key={t} style={[s.row, { paddingVertical: 3 }]}>
                <Text style={{ fontFamily: "Helvetica", fontSize: 8.5, color: C.accent, width: 16 }}>{i + 1}</Text>
                <Text style={{ fontFamily: "Helvetica", fontSize: 8.5, color: C.ink }}>{t}</Text>
              </View>
            ))}
          </View>
        </View>

        <View style={{ marginTop: 26, borderTopWidth: 0.75, borderTopColor: C.hair, paddingTop: 14 }}>
          <Text style={[s.label, { marginBottom: 7 }]}>IN BRIEF</Text>
          <Text style={[s.body, { fontSize: 10.5, lineHeight: 1.6 }]}>{firstSentences(v.rationale, 3)}</Text>
          <Text style={[s.small, { marginTop: 12 }]}>
            The reasoning behind this verdict is set out in Section 1, the arguments on both sides in Section 2,
            and the evidence every claim rests on in Section 4.
          </Text>
        </View>

        <View style={{ position: "absolute", left: 56, right: 56, bottom: 34 }}>
          <View style={{ borderTopWidth: 0.75, borderTopColor: C.rule, paddingTop: 8 }}>
            <Text style={s.footerText}>
              Produced by Target Tribunal, an automated multi-agent assessment system. Evidence is drawn from public
              databases and every claim is cited to an exhibit in Section 4. AI-generated analysis: a research aid,
              not medical, regulatory or investment advice.
            </Text>
          </View>
        </View>
      </Page>

      {/* ------------------------------------------- 1. verdict and reasoning */}
      <Page size="A4" style={s.page} layout={chrome(title)}>
        <Section n={1} title="Verdict and reasoning" />

        <SubHead>1.1 The ruling</SubHead>
        <Text style={s.body}>{v.rationale}</Text>

        <SubHead>1.2 Scorecard</SubHead>
        <Text style={[s.small, { marginBottom: 8 }]}>
          Each dimension was scored from 1 (very weak) to 5 (excellent) before the decision was reached.
        </Text>
        <View style={[s.row, { borderBottomWidth: 1, borderBottomColor: C.ink, paddingBottom: 4 }]}>
          <Text style={[s.label, { flex: 1 }]}>DIMENSION</Text>
          <Text style={[s.label, { width: 96 }]}>SCORE</Text>
          <Text style={[s.label, { width: 26, textAlign: "right" }]}>/5</Text>
          <Text style={[s.label, { width: 80, textAlign: "right" }]}>ASSESSMENT</Text>
        </View>
        {SCORES.map(([k, label], i) => {
          const n = v.scorecard[k];
          const color = n >= 4 ? C.good : n === 3 ? C.mid : C.bad;
          return (
            <View key={k} wrap={false}
              style={[s.row, { alignItems: "center", paddingVertical: 6, borderBottomWidth: 0.5, borderBottomColor: C.hair, backgroundColor: i % 2 ? C.tint : undefined }]}>
              <Text style={{ fontFamily: "Helvetica", fontSize: 9.5, color: C.ink, flex: 1, paddingLeft: 3 }}>{label}</Text>
              <View style={{ width: 96 }}><Bar value={n} max={5} color={color} /></View>
              <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 9.5, color, width: 26, textAlign: "right" }}>{n}</Text>
              <Text style={{ fontFamily: "Helvetica", fontSize: 8.5, color: C.muted, width: 80, textAlign: "right", paddingRight: 3 }}>
                {SCORE_WORD[n]}
              </Text>
            </View>
          );
        })}

        <SubHead>1.3 Decisive points</SubHead>
        <Bullets points={v.decisive_points} color={C.accent} />
        {decisive.length > 0 && (
          <Text style={[s.small, { marginTop: 4 }]}>Decisive exhibits: {decisive.join(", ")}.</Text>
        )}

        <SubHead>1.4 Grounds for appeal</SubHead>
        <Text style={[s.small, { marginBottom: 6 }]}>Evidence that would change this verdict:</Text>
        {v.what_would_change_my_mind.map((x, i) => (
          <View key={i} style={[s.row, { marginBottom: 5 }]} wrap={false}>
            <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 9, color: C.accent, width: 14 }}>{i + 1}</Text>
            <Text style={[s.body, { flex: 1 }]}>{x}</Text>
          </View>
        ))}
      </Page>

      {/* ----------------------------------------------- 2. opposing arguments */}
      <Page size="A4" style={s.page} layout={chrome(title)}>
        <Section
          n={2}
          title="Opposing arguments"
          intro="Two agents argued the case from opposed positions. Each had to cite exhibits from the ledger; citations to exhibits that do not exist are removed automatically and reported to the judge."
        />

        <SubHead>2.1 The strongest point on each side</SubHead>
        <View style={s.row}>
          {([["FOR THE PROGRAMME", v.strongest_bull_point, C.bull], ["AGAINST", v.strongest_bear_point, C.bear]] as const).map(([lbl, text, color], i) => (
            <View key={lbl} style={{ flex: 1, marginRight: i === 0 ? 14 : 0, borderTopWidth: 2, borderTopColor: color, paddingTop: 8 }}>
              <Text style={[s.label, { color }]}>{lbl}</Text>
              <Text style={[s.body, { marginTop: 5 }]}>{text}</Text>
            </View>
          ))}
        </View>

        <SubHead>2.2 Transcript</SubHead>
        {run.debate.map((t, i) => {
          const forProgramme = t.agent === "bull";
          const color = forProgramme ? C.bull : C.bear;
          const a = t.argument;
          const warning = run.warnings.find((w) => w.agent === `${t.agent} r${t.round}`);
          return (
            <View key={i} style={{ marginBottom: 14 }}>
              <View style={[s.row, { alignItems: "center", marginBottom: 5 }]} wrap={false} minPresenceAhead={90}>
                <View style={{ width: 3, height: 11, backgroundColor: color, marginRight: 6 }} />
                <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 9, color }}>
                  {forProgramme ? "FOR THE PROGRAMME" : "AGAINST"}
                </Text>
                <Text style={{ fontFamily: "Helvetica", fontSize: 8, color: C.faint, marginLeft: 8 }}>
                  Round {t.round} of {rounds}
                </Text>
              </View>
              <Text style={{ fontFamily: "Times-Italic", fontSize: 10.5, color: C.ink, marginBottom: 6, lineHeight: 1.45 }}>
                {a.headline}
              </Text>
              <Bullets points={a.points} color={color} />
              {a.rebuttals.length > 0 && (
                <>
                  <Text style={[s.label, { marginTop: 6, marginBottom: 4 }]}>IN REBUTTAL</Text>
                  <Bullets points={a.rebuttals} color={color} />
                </>
              )}
              {a.concessions.map((x, j) => (
                <Text key={j} style={{ fontFamily: "Times-Italic", fontSize: 9.5, color: C.muted, marginTop: 4, lineHeight: 1.45 }}>
                  Concedes: {x}
                </Text>
              ))}
              {warning && (
                <View style={{ marginTop: 6, backgroundColor: C.tint, borderLeftWidth: 2, borderLeftColor: C.bad, padding: 6 }}>
                  <Text style={[s.small, { color: C.bad }]}>
                    Struck from the record: cited {warning.invalid_ids.join(", ")}, which{" "}
                    {warning.invalid_ids.length > 1 ? "do" : "does"} not exist in the ledger.
                  </Text>
                </View>
              )}
            </View>
          );
        })}
      </Page>

      {/* ------------------------------------------------- 2.3 clerk findings */}
      {checked > 0 && (
        <Page size="A4" style={s.page} layout={chrome(title)}>
          <Text style={[s.h3, { marginBottom: 5 }]}>2.3 The clerk&apos;s findings</Text>
          <Text style={[s.small, { marginBottom: 10 }]}>
            Every cited claim was re-read against the exact exhibits it cited. {checked} claim
            {checked === 1 ? " was" : "s were"} examined; {faults.length || "none"}
            {faults.length === 1 ? " was" : " were"} found to outrun the evidence. The judge was shown these
            findings and told to treat an unsupported claim as a serious blow to that side.
          </Text>
          {faults.length === 0 ? (
            <Text style={s.body}>Every cited claim said what its exhibits say.</Text>
          ) : (
            <>
              <View style={[s.row, { borderBottomWidth: 1, borderBottomColor: C.ink, paddingBottom: 4 }]}>
                <Text style={[s.label, { width: 54 }]}>SIDE</Text>
                <Text style={[s.label, { width: 42 }]}>ROUND</Text>
                <Text style={[s.label, { width: 66 }]}>RULING</Text>
                <Text style={[s.label, { flex: 1 }]}>CLAIM AND WHAT THE EXHIBITS SHOW</Text>
              </View>
              {faults.map(({ side, round, c }, i) => (
                <View key={i} wrap={false}
                  style={[s.row, { paddingVertical: 6, borderBottomWidth: 0.5, borderBottomColor: C.hair, backgroundColor: i % 2 ? C.tint : undefined }]}>
                  <Text style={{ fontFamily: "Helvetica", fontSize: 8.5, width: 54, paddingLeft: 3, color: side === "For" ? C.bull : C.bear }}>{side}</Text>
                  <Text style={{ fontFamily: "Helvetica", fontSize: 8.5, width: 42, color: C.muted }}>{round}</Text>
                  <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 7.5, width: 66, color: c.verdict === "unsupported" ? C.bad : C.mid }}>
                    {c.verdict.toUpperCase()}
                  </Text>
                  <View style={{ flex: 1, paddingRight: 3 }}>
                    <Text style={{ fontSize: 9, lineHeight: 1.45 }}>{c.claim}</Text>
                    <Text style={{ fontSize: 8.5, lineHeight: 1.45, color: C.muted, marginTop: 2 }}>
                      Clerk: {c.reason} (cited {c.evidence_ids.join(", ")})
                    </Text>
                  </View>
                </View>
              ))}
            </>
          )}
        </Page>
      )}

      {/* -------------------------------------------- 3. investigator reports */}
      <Page size="A4" style={s.page} layout={chrome(title)}>
        <Section
          n={3}
          title="Investigator reports"
          intro="Four specialists analysed the case independently. Each saw only the exhibits in its own field, so the reports do not influence one another."
        />
        {Object.entries(reports).map(([key, r]) => (
          <View key={key} style={{ marginBottom: 16 }}>
            <View wrap={false} minPresenceAhead={70}>
              <Text style={[s.h3, { marginBottom: 4 }]}>{INVESTIGATOR[key] ?? key}</Text>
              <Text style={s.body}>{r.summary}</Text>
            </View>
            {r.findings.map((f, i) => {
              const color = f.direction === "supports" ? C.good : f.direction === "undermines" ? C.bad : C.muted;
              return (
                <View key={i} style={[s.row, { marginTop: 5 }]} wrap={false}>
                  <View style={{ width: 74 }}>
                    <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 7, color, letterSpacing: 0.5 }}>
                      {f.direction.toUpperCase()}
                    </Text>
                    <Text style={{ fontFamily: "Helvetica", fontSize: 7, color: C.faint }}>{f.strength}</Text>
                  </View>
                  <Text style={[s.body, { flex: 1 }]}>
                    {f.statement}
                    <Cites ids={f.evidence_ids} />
                  </Text>
                </View>
              );
            })}
            {r.gaps.length > 0 && (
              <Text style={[s.small, { marginTop: 6 }]}>
                <Text style={{ fontFamily: "Helvetica-Bold" }}>Gaps. </Text>
                {r.gaps.join("; ")}
              </Text>
            )}
          </View>
        ))}
      </Page>

      {/* --------------------------------------------------- 4. evidence ledger */}
      <Page size="A4" style={s.page} layout={chrome(title)}>
        <Section
          n={4}
          title="Evidence ledger"
          intro="Every exhibit was built directly from a database record by code; the agents never write evidence, only cite it. Links point to the underlying record."
        />
        <View style={[s.row, { flexWrap: "wrap", marginBottom: 10 }]}>
          {counts.map(([label, n]) => (
            <Text key={label} style={[s.small, { marginRight: 14 }]}>
              <Text style={{ fontFamily: "Helvetica-Bold", color: C.ink }}>{n}</Text> {label.toLowerCase()}
            </Text>
          ))}
        </View>
        <View style={[s.row, { borderBottomWidth: 1, borderBottomColor: C.ink, paddingBottom: 4 }]} fixed>
          <Text style={[s.label, { width: 84 }]}>EXHIBIT</Text>
          <Text style={[s.label, { flex: 1 }]}>STATEMENT AND SOURCE</Text>
        </View>
        {evidence.map((e, i) => (
          <View key={e.id} wrap={false}
            style={[s.row, { paddingVertical: 5, borderBottomWidth: 0.5, borderBottomColor: C.hair, backgroundColor: i % 2 ? C.tint : undefined }]}>
            <View style={{ width: 84, paddingLeft: 3 }}>
              <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 7.5, color: C.accent }}>{e.id}</Text>
              <Text style={{ fontFamily: "Helvetica", fontSize: 6.5, color: C.faint }}>{CATEGORY_LABEL[e.category]}</Text>
            </View>
            <View style={{ flex: 1, paddingRight: 3 }}>
              <Text style={{ fontSize: 9, lineHeight: 1.45 }}>{e.statement}</Text>
              <Text style={{ fontFamily: "Helvetica", fontSize: 7, color: C.faint, marginTop: 1.5 }}>
                {e.source}
                {e.url ? " · " : ""}
                {e.url ? <Link src={e.url} style={{ color: C.accent, textDecoration: "none" }}>{e.url}</Link> : null}
              </Text>
            </View>
          </View>
        ))}
      </Page>

      {/* ------------------------------------------------ 5. method and limits */}
      <Page size="A4" style={s.page} layout={chrome(title)}>
        <Section n={5} title="Method and limitations" />

        <SubHead>5.1 How this report was produced</SubHead>
        <Text style={s.body}>
          Evidence was gathered automatically from Open Targets, ChEMBL and ClinicalTrials.gov and converted into
          numbered exhibits by code. Four specialist agents each analysed one slice of that evidence. Two further
          agents then argued for and against starting a programme over {rounds} round{rounds > 1 ? "s" : ""}, citing
          exhibits by number. After every turn a clerk agent re-read each cited claim against the exact exhibits it
          cited and ruled it supported, overstated or unsupported; those rulings went to the judge. A judge agent
          then scored six dimensions and delivered the verdict in Section 1. Citations
          were checked against the ledger after every step, and any exhibit number that does not exist was removed
          before the judge saw the argument.
        </Text>

        <SubHead>5.2 Run details</SubHead>
        {([
          ["Model", run.llm.model ?? "unknown"],
          ["Provider", run.llm.provider ?? "unknown"],
          ["Model calls", run.llm.calls != null ? String(run.llm.calls) : "unknown"],
          ["Exhibits", String(evidence.length)],
          ["Invalid citations removed", String(invalidCount)],
          ["Claims examined by the clerk", String(checked)],
          ["Claims the exhibits did not carry", String(faults.length)],
          ["Report generated", date],
        ] as const).map(([k, val]) => (
          <View key={k} style={[s.row, { paddingVertical: 3.5, borderBottomWidth: 0.5, borderBottomColor: C.hair }]}>
            <Text style={{ fontFamily: "Helvetica", fontSize: 8.5, color: C.muted, width: 150 }}>{k}</Text>
            <Text style={{ fontFamily: "Helvetica", fontSize: 8.5, color: C.ink, flex: 1 }}>{val}</Text>
          </View>
        ))}

        <SubHead>5.3 Limitations</SubHead>
        {[
          "The analysis is generated by language models. An argument can be fluent and still be wrong, and a cited exhibit does not guarantee that the claim attached to it follows from that exhibit.",
          "Evidence is limited to three public databases queried at the time of the run. Unpublished data, most of the primary literature and commercial intelligence are not represented.",
          "Absence of evidence is recorded as a gap, not as a negative finding. A database that could not be reached is noted as such in the ledger.",
          "Scores are relative judgements on a 1–5 scale, not calibrated probabilities. Confidence reflects certainty given the evidence available, not the quality of the target.",
        ].map((t, i) => (
          <View key={i} style={[s.row, { marginBottom: 5 }]} wrap={false}>
            <View style={{ width: 11, paddingTop: 4.5 }}><View style={{ width: 3, height: 3, backgroundColor: C.faint }} /></View>
            <Text style={[s.body, { flex: 1 }]}>{t}</Text>
          </View>
        ))}

        <View style={{ marginTop: 18, borderTopWidth: 0.75, borderTopColor: C.rule, paddingTop: 8 }}>
          <Text style={s.small}>End of report · {c.target_symbol} for {c.disease} · {date}</Text>
        </View>
      </Page>
    </Document>
  );
}

/** Build the PDF in the browser and trigger a download. */
export async function downloadReport(run: Run) {
  const { pdf } = await import("@react-pdf/renderer");
  const blob = await pdf(<ReportDocument run={run} />).toBlob();
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `target-tribunal-${run.case_file.case.target_symbol.toLowerCase()}-report.pdf`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
