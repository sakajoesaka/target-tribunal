# Target Tribunal

A multi-agent "courtroom" for drug targets. Give it a gene (and optionally a disease).
Specialist agents investigate real biomedical databases, a **Bull** and a **Bear** debate
whether to start a drug program, and a **Judge** delivers a verdict: **pursue / watch / kill**.

```
gene + disease
     │
     ▼
[1] Evidence ledger  ← Open Targets · ChEMBL · ClinicalTrials.gov   (code, no LLM)
     │   every fact gets an ID: GEN-1, CHEM-2, CT-NCT01687998 …
     ▼
[2] Investigators    Biologist · Geneticist · Medicinal Chemist · Clinical Analyst
     │   each reads only its slice, writes cited findings
     ▼
[3] Debate           Bull ⇄ Bear, N rounds, must cite evidence IDs
     ▼
[4] Judge            scorecard (6 dimensions) → pursue / watch / kill
                     + confidence + "what would change my mind"
```

**Why it can be trusted more than a single chatbot answer**
- The evidence is built by code from database records, so the LLM never writes the facts.
- Every claim cites evidence IDs, and IDs not in the ledger are stripped and reported to the Judge.
- Agents have opposed incentives, so weak arguments get attacked.

## Setup

```bash
uv sync
cp .env.example .env          # add your free key from https://aistudio.google.com/apikey
```

## Usage

```bash
uv run tribunal evidence PCSK9                       # inspect the evidence ledger (no LLM)
uv run tribunal judge PCSK9 -d hypercholesterolemia  # full tribunal (~9 LLM calls)
uv run tribunal judge CETP -d "coronary artery disease" --rounds 1
uv run tribunal judge PCSK9 --provider mock          # offline dry run, no key needed
uv run tribunal screen "Parkinson disease"           # rank a disease's targets by neglect (no LLM)
uv run tribunal judge GIGYF1 -d "type 2 diabetes mellitus" --from-screen   # with the neglect brief
uv run tribunal models                               # models your key can use
uv run pytest                                        # offline tests
```

Each run writes `runs/<timestamp>-<case>/report.md` (readable report with source links) and
`run.json` (the full structured record, which a web UI will read later).

**Free-tier tips:** a run costs 4 + 2×rounds + 1 LLM calls. LLM outputs and database responses are
cached in `.cache/`, so re-running the same case is free. Use `--provider mock` while you work on
anything that isn't the prompts.

## Good test cases (known outcomes)

| Target | Disease | Real-world outcome |
|---|---|---|
| PCSK9 | hypercholesterolemia | Success: approved antibodies and an siRNA (but now a crowded field) |
| CETP | coronary artery disease | Repeated Phase 3 failures (torcetrapib, dalcetrapib, evacetrapib) |
| BACE1 | Alzheimer disease | Several Phase 3 programs stopped for futility or safety |
| ANGPTL3 | hypercholesterolemia | Strong human genetics, approved antibody (evinacumab) |

## Web app (pixel courtroom)

Live at https://target-tribunal.vercel.app. A Next.js frontend in `web/` plus the Python API
(`src/target_tribunal/server.py`), deployed together with Vercel Services (see `vercel.json`).

```bash
# local: two terminals
uv run uvicorn target_tribunal.server:app --port 8000   # API (add TRIBUNAL_PROVIDER=mock to save quota)
cd web && npm run dev                                    # http://localhost:3000, forwards /api to :8000

# deploy
vercel deploy --prod
```

Server settings live in Vercel env vars: `GEMINI_API_KEY` (secret), `TRIBUNAL_MODEL`,
`TRIBUNAL_FALLBACK_MODELS`, and optionally `TRIBUNAL_ACCESS_CODE` to lock live trials.
The "recorded trial" button replays `web/public/demo/pcsk9.json` and needs no AI calls.

## Project layout

```
src/target_tribunal/
  sources/     Open Targets, ChEMBL, ClinicalTrials.gov clients → Evidence
  agents/      prompts.py (all prompts), investigators, debate + judge, citation enforcement
  llm/         provider interface; gemini.py, mock.py (add claude.py here later)
  models.py    Pydantic schemas: evidence, case file, findings, arguments, verdict
  screen.py    the neglect screen: a disease's targets ranked, and the brief a docket target carries
  pipeline.py  gather → investigate → debate → judge → save
  cli.py       `tribunal` command
```

## Switching to Claude later
Implement `LLM._complete()` in `llm/claude.py` (same signature as `gemini.py`) and register it in
`llm/__init__.py`. No agent code changes.

## Roadmap
- [x] Phase 1–2: evidence ledger, investigators, Bull/Bear debate, Judge
- [ ] Phase 3: Safety red-team witness and trial-failure Historian in the debate
- [x] Phase 4a: disease → neglected targets (the docket), its finding entered into evidence
- [ ] Phase 4b: other entry points: drug → repurposing, NCT ID → post-mortem
- [ ] Phase 5: web UI (TypeScript) reading `run.json`, plus an evaluation harness over known cases
