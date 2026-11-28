/* eslint-disable jsx-a11y/alt-text -- react-pdf <Image> is not an HTML img and has no alt prop; the sprites are decorative */
/**
 * The downloadable case report, rendered to a real PDF with @react-pdf/renderer.
 * Loaded on demand (dynamic import) so it never slows down the game itself.
 * Printable "case file" look: cream paper, ink text, the courtroom's accents.
 */

import { Document, Font, Image, Link, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { Point, Run, Scorecard } from "./types";

const C = {
  paper: "#FBF7EE", ink: "#1d1930", muted: "#5f5878", line: "#e2d9c6", panel: "#f3ecdc",
  night: "#1d1930", bull: "#1782a8", bear: "#c9640f", judge: "#b08600", verified: "#2f8a45", struck: "#cc3d57",
};
const DECISION = { pursue: { label: "PURSUE", color: C.verified }, watch: { label: "WATCH", color: C.judge }, kill: { label: "KILL", color: C.struck } };
const SCORES: [keyof Scorecard, string][] = [
  ["genetic_evidence", "Genetic evidence"], ["biology_and_mechanism", "Biology & mechanism"], ["tractability", "Tractability"],
  ["safety", "Safety"], ["clinical_precedent", "Clinical precedent"], ["differentiation", "Differentiation"],
];
const INVESTIGATOR_TITLE: Record<string, string> = {
  biologist: "Target Biologist", geneticist: "Human Geneticist", chemist: "Medicinal Chemist", clinician: "Clinical Development Analyst",
};

let fontsFor: string | null = null;
function registerFonts(base: string) {
  if (fontsFor === base) return;
  Font.register({ family: "PressStart", src: `${base}/fonts/PressStart2P-Regular.ttf` });
  Font.register({ family: "VT323", src: `${base}/fonts/VT323-Regular.ttf` });
  Font.registerHyphenationCallback((word) => [word]); // never split words with hyphens
  fontsFor = base;
}

const s = StyleSheet.create({
  page: { backgroundColor: C.paper, color: C.ink, fontFamily: "Helvetica", fontSize: 10, lineHeight: 1.45, paddingTop: 64, paddingBottom: 56, paddingHorizontal: 44 },
  header: { position: "absolute", top: 24, left: 44, right: 44, flexDirection: "row", justifyContent: "space-between", borderBottom: `1.5pt solid ${C.ink}`, paddingBottom: 6 },
  headerText: { fontFamily: "PressStart", fontSize: 6.5, color: C.ink },
  footer: { position: "absolute", bottom: 22, left: 44, right: 44, flexDirection: "row", justifyContent: "space-between", fontSize: 7, color: C.muted },
  h1: { fontFamily: "PressStart", fontSize: 13, marginBottom: 14, lineHeight: 1.5 },
  h2: { fontFamily: "PressStart", fontSize: 8.5, marginTop: 14, marginBottom: 8, lineHeight: 1.5 },
  label: { fontFamily: "PressStart", fontSize: 6.5, color: C.muted, marginBottom: 4 },
  body: { fontSize: 10.5, lineHeight: 1.5 },
  card: { backgroundColor: C.panel, border: `1pt solid ${C.line}`, padding: 12, marginBottom: 10 },
  cite: { fontFamily: "Courier-Bold", fontSize: 8.5, color: C.muted },
  tag: { fontFamily: "PressStart", fontSize: 6, color: "#fff", paddingVertical: 3, paddingHorizontal: 5, alignSelf: "flex-start" },
  row: { flexDirection: "row" },
});

function Cites({ ids }: { ids: string[] }) {
  return ids.length ? <Text style={s.cite}>  {ids.map((i) => `[${i}]`).join(" ")}</Text> : <Text style={[s.cite, { color: C.struck }]}>  (uncited)</Text>;
}

function Chrome({ title }: { title: string }) {
  return (
    <>
      <View style={s.header} fixed>
        <Text style={s.headerText}>TARGET TRIBUNAL · CASE REPORT</Text>
        <Text style={s.headerText}>{title.toUpperCase()}</Text>
      </View>
      <View style={s.footer} fixed>
        <Text>AI-generated analysis from public databases. A research aid, not medical or investment advice.</Text>
        <Text render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
      </View>
    </>
  );
}

function Bar({ value, color, cells = 5, w = 16 }: { value: number; color: string; cells?: number; w?: number }) {
  return (
    <View style={[s.row, { gap: 3 }]}>
      {Array.from({ length: cells }, (_, i) => (
        <View key={i} style={{ width: w, height: 9, backgroundColor: i < value ? color : C.line, border: `1pt solid ${C.ink}` }} />
      ))}
    </View>
  );
}

function PointList({ points, color }: { points: Point[]; color: string }) {
  return (
    <>
      {points.map((p, i) => (
        <View key={i} style={[s.row, { marginBottom: 5 }]} wrap={false}>
          <Text style={{ color, width: 12, fontFamily: "Helvetica-Bold" }}>•</Text>
          <Text style={[s.body, { flex: 1 }]}>{p.claim}<Cites ids={p.evidence_ids} /></Text>
        </View>
      ))}
    </>
  );
}

export function ReportDocument({ run, base }: { run: Run; base: string }) {
  registerFonts(base);
  const { case: c, evidence, reports } = run.case_file;
  const v = run.verdict;
  const d = DECISION[v.decision];
  const title = `${c.target_symbol} for ${c.disease}`;
  const rounds = Math.max(1, ...run.debate.map((t) => t.round));
  const date = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const sprite = (who: string) => `${base}/sprites/large/${who}.png`;
  const decisive = [...new Set(v.decisive_points.flatMap((p) => p.evidence_ids))];

  return (
    <Document title={`Target Tribunal: ${title}`} author="Target Tribunal" subject="Drug target case report">
      {/* ---------------- cover ---------------- */}
      <Page size="A4" style={[s.page, { paddingTop: 44 }]}>
        <View style={{ backgroundColor: C.night, padding: 28, marginBottom: 22 }}>
          <Text style={{ fontFamily: "PressStart", fontSize: 9, color: "#ffd23f", marginBottom: 18 }}>TARGET TRIBUNAL · CASE REPORT</Text>
          <View style={[s.row, { alignItems: "center", gap: 22 }]}>
            <Image src={sprite("judge")} style={{ width: 112, height: 112 }} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: "PressStart", fontSize: 17, color: "#f2ecdc", lineHeight: 1.5 }}>{c.target_symbol}</Text>
              <Text style={{ fontFamily: "VT323", fontSize: 22, color: "#b9afd0", marginTop: 4 }}>for {c.disease}</Text>
              <Text style={{ fontSize: 9, color: "#b9afd0", marginTop: 10 }}>{c.target_name} · {c.target_id}</Text>
            </View>
          </View>
        </View>

        <Text style={s.label}>THE QUESTION BEFORE THE COURT</Text>
        <Text style={[s.body, { fontSize: 13, marginBottom: 22 }]}>
          Should a biotech start a new drug discovery program that modulates {c.target_symbol} to treat {c.disease}?
        </Text>

        <View style={[s.row, { gap: 18, marginBottom: 22, alignItems: "center" }]}>
          <View style={{ border: `4pt solid ${d.color}`, paddingVertical: 14, paddingHorizontal: 26, transform: "rotate(-5deg)", backgroundColor: "#fff" }}>
            <Text style={{ fontFamily: "PressStart", fontSize: 28, lineHeight: 1.25, color: d.color, textAlign: "center" }}>{d.label}</Text>
            <Text style={{ fontFamily: "PressStart", fontSize: 6, lineHeight: 1.4, color: C.ink, marginTop: 10, textAlign: "center" }}>FOR A NEW PROGRAM</Text>
          </View>
          <View style={{ flex: 1, paddingLeft: 12 }}>
            <Text style={s.label}>CONFIDENCE {Math.round(v.confidence * 100)}%</Text>
            <Bar value={Math.round(v.confidence * 10)} cells={10} color={C.judge} w={20} />
          </View>
        </View>

        <View style={s.card}>
          {[
            ["Date", date],
            ["Evidence", `${evidence.length} exhibits from Open Targets, ChEMBL and ClinicalTrials.gov`],
            ["Proceedings", `4 investigators · ${rounds} debate round${rounds > 1 ? "s" : ""} · 1 judge`],
            ["Model", `${run.llm.model ?? "unknown"}${run.llm.calls != null ? ` (${run.llm.calls} calls)` : ""}`],
          ].map(([k, val]) => (
            <View key={k} style={[s.row, { marginBottom: 4 }]}>
              <Text style={[s.label, { width: 90, marginBottom: 0 }]}>{k.toUpperCase()}</Text>
              <Text style={{ flex: 1 }}>{val}</Text>
            </View>
          ))}
        </View>
        <View style={s.footer} fixed>
          <Text>AI-generated analysis from public databases. A research aid, not medical or investment advice.</Text>
          <Text render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
        </View>
      </Page>

      {/* ---------------- ruling ---------------- */}
      <Page size="A4" style={s.page}>
        <Chrome title={title} />
        <Text style={s.h1}>THE RULING</Text>
        <Text style={s.label}>THE COURT FINDS</Text>
        <Text style={[s.body, { marginBottom: 14 }]}>{v.rationale}</Text>

        <Text style={s.h2} minPresenceAhead={90}>SCORECARD</Text>
        <View style={s.card}>
          {SCORES.map(([k, label]) => {
            const n = v.scorecard[k];
            const color = n >= 4 ? C.verified : n === 3 ? C.judge : C.struck;
            return (
              <View key={k} style={[s.row, { alignItems: "center", marginBottom: 5 }]}>
                <Text style={{ width: 150 }}>{label}</Text>
                <Bar value={n} color={color} />
                <Text style={{ fontFamily: "PressStart", fontSize: 7, color, marginLeft: 10 }}>{n}/5</Text>
              </View>
            );
          })}
        </View>

        <View style={[s.row, { gap: 10 }]}>
          {([["bull", "STRONGEST BULL POINT", v.strongest_bull_point, C.bull], ["bear", "STRONGEST BEAR POINT", v.strongest_bear_point, C.bear]] as const).map(([who, lbl, text, color]) => (
            <View key={who} style={[s.card, { flex: 1, borderLeft: `4pt solid ${color}` }]}>
              <View style={[s.row, { alignItems: "center", gap: 8, marginBottom: 6 }]}>
                <Image src={sprite(who)} style={{ width: 28, height: 28 }} />
                <Text style={[s.label, { color, marginBottom: 0 }]}>{lbl}</Text>
              </View>
              <Text style={s.body}>{text}</Text>
            </View>
          ))}
        </View>

        <Text style={s.h2} minPresenceAhead={90}>GROUNDS FOR APPEAL</Text>
        <Text style={[s.body, { color: C.muted, marginBottom: 6 }]}>Evidence that would change this verdict:</Text>
        {v.what_would_change_my_mind.map((x, i) => (
          <View key={i} style={[s.row, { marginBottom: 4 }]}>
            <Text style={{ width: 14, color: C.judge, fontFamily: "Helvetica-Bold" }}>{i + 1}.</Text>
            <Text style={[s.body, { flex: 1 }]}>{x}</Text>
          </View>
        ))}

        <Text style={s.h2} minPresenceAhead={90}>DECISIVE POINTS</Text>
        <PointList points={v.decisive_points} color={C.judge} />
        <Text style={[s.cite, { marginTop: 4 }]}>Decisive exhibits: {decisive.join("  ")}</Text>
      </Page>

      {/* ---------------- debate ---------------- */}
      <Page size="A4" style={s.page}>
        <Chrome title={title} />
        <Text style={s.h1}>THE DEBATE</Text>
        <Text style={[s.body, { color: C.muted, marginBottom: 10 }]}>
          Bracketed IDs cite exhibits in the evidence ledger. Citations to exhibits that do not exist are removed automatically
          {run.warnings.length ? ` (${run.warnings.length} removal${run.warnings.length > 1 ? "s" : ""} in this trial)` : " (none were needed in this trial)"}.
        </Text>
        {run.debate.map((t, i) => {
          const color = t.agent === "bull" ? C.bull : C.bear;
          const a = t.argument;
          return (
            <View key={i} style={{ marginBottom: 12 }}>
              <View style={[s.row, { alignItems: "center", gap: 8, marginBottom: 6 }]} wrap={false} minPresenceAhead={110}>
                <Image src={sprite(t.agent)} style={{ width: 22, height: 22 }} />
                <Text style={[s.tag, { backgroundColor: color }]}>{t.agent.toUpperCase()} · ROUND {t.round}</Text>
              </View>
              <Text style={[s.body, { fontFamily: "Helvetica-Oblique", marginBottom: 6 }]}>{a.headline}</Text>
              <PointList points={a.points} color={color} />
              {a.rebuttals.length > 0 && <Text style={[s.label, { marginTop: 4 }]}>REBUTTALS</Text>}
              <PointList points={a.rebuttals} color={color} />
              {a.concessions.map((x, j) => (
                <Text key={j} style={[s.body, { color: C.muted, marginTop: 2 }]}>Concedes: {x}</Text>
              ))}
            </View>
          );
        })}
      </Page>

      {/* ---------------- investigators ---------------- */}
      <Page size="A4" style={s.page}>
        <Chrome title={title} />
        <Text style={s.h1}>INVESTIGATOR REPORTS</Text>
        {Object.entries(reports).map(([key, r]) => (
          <View key={key} style={{ marginBottom: 12 }}>
            <View style={[s.row, { alignItems: "center", gap: 8, marginBottom: 6 }]} wrap={false} minPresenceAhead={110}>
              <Image src={sprite(key)} style={{ width: 22, height: 22 }} />
              <Text style={[s.tag, { backgroundColor: "#7a5cc4" }]}>{(INVESTIGATOR_TITLE[key] ?? key).toUpperCase()}</Text>
            </View>
            <Text style={[s.body, { marginBottom: 6 }]}>{r.summary}</Text>
            {r.findings.map((f, i) => (
              <View key={i} style={[s.row, { marginBottom: 4 }]} wrap={false}>
                <Text style={{ width: 70, fontSize: 7.5, fontFamily: "Helvetica-Bold", color: f.direction === "supports" ? C.verified : f.direction === "undermines" ? C.struck : C.muted }}>
                  {f.direction.toUpperCase()}{"\n"}{f.strength}
                </Text>
                <Text style={[s.body, { flex: 1 }]}>{f.statement}<Cites ids={f.evidence_ids} /></Text>
              </View>
            ))}
            {r.gaps.length > 0 && <Text style={[s.body, { color: C.muted }]}>Gaps: {r.gaps.join("; ")}</Text>}
          </View>
        ))}
      </Page>

      {/* ---------------- evidence ---------------- */}
      <Page size="A4" style={s.page}>
        <Chrome title={title} />
        <Text style={s.h1}>EVIDENCE LEDGER</Text>
        <Text style={[s.body, { color: C.muted, marginBottom: 10 }]}>
          Built by code directly from database records; the AI agents never write evidence. {evidence.length} exhibits.
        </Text>
        {evidence.map((e) => (
          <View key={e.id} style={[s.row, { borderBottom: `0.75pt solid ${C.line}`, paddingVertical: 5 }]} wrap={false}>
            <Text style={{ width: 92, fontFamily: "Courier-Bold", fontSize: 8 }}>{e.id}</Text>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 9 }}>{e.statement}</Text>
              <Text style={{ fontSize: 7.5, color: C.muted, marginTop: 2 }}>
                {e.source}{e.url ? "  ·  " : ""}{e.url ? <Link src={e.url} style={{ color: C.bull }}>{e.url}</Link> : null}
              </Text>
            </View>
          </View>
        ))}
      </Page>
    </Document>
  );
}

/** Build the PDF in the browser and trigger a download. */
export async function downloadReport(run: Run) {
  const { pdf } = await import("@react-pdf/renderer");
  const blob = await pdf(<ReportDocument run={run} base={window.location.origin} />).toBlob();
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `target-tribunal-${run.case_file.case.target_symbol.toLowerCase()}-report.pdf`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
