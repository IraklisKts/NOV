# NOV AI Sports Science Assistant: implementation roadmap

**Status:** Draft proposal for review, 2026-12-18. **No implementation starts before this set is reviewed** (brief §12).

## 1. Shape of the roadmap

The phases are ordered so that useful work can start **without** waiting for the approvals that real athlete data needs. Each phase ends with an evaluation gate (Evaluation §1).

```
Phase 0  Governance & decisions ───────────────────────────────┐ (runs in parallel)
Phase A  Knowledge assistant (literature, no athlete data)     │
Phase B  Measurement & analytics foundations (no AI)           │
Phase C  Coaching contexts on synthetic data                   │
Phase D  Coaching contexts on real data ◀── needs AI-1 ────────┤
Phase E  Sleep & wellness module        ◀── needs AI-2 ────────┤
Phase F  PhD workspace with research data ◀── needs AI-3 ──────┘
```

## 2. Phases

### Phase 0: governance and decisions (start now, in parallel)

**Goal:** the approvals and choices without which phases D–F cannot start.

- Club approval of real-data processing (Q1), the DPIA covering the AI provider, embeddings provider and storage, and a data processing agreement. Decision **AI-1**.
- Decide on a sleep & wellness module: scope, instruments, consent of athletes and guardians, access, retention. Decision **AI-2**.
- PhD: ethics application, data-management plan, consent forms, key holder. Decision **AI-3**.
- Decisions **AI-4** (measurement metadata), **AI-5** (embeddings provider) and **AI-6** (budget).
- Anthropic account set up for the organisation: workspace, budget limits, retention configuration, inference geography.

**Exit:** each decision is recorded in `docs/00-README.md`.

### Phase A: knowledge assistant (no athlete data)

> **Status 2026-12-18 — A.1 built** (switched off by default; needs Anthropic credentials, see `docs/development.md`):
>
> - `/assistant` with the context selector (*Coaching*, *Scientific research* on; the others shown as later phases), streaming answers, conversation history, delete.
> - Manual tool loop on the server (`claude-opus-5-5`, adaptive thinking, effort per context, cached system prompt, refusal fallback, 12-tool-call cap), context policy on every call, append-only `ai_tool_calls`.
> - Tools: `search_knowledge_base`, `search_scientific_literature` (Europe PMC + Crossref verification), `save_reference_to_library`, `get_team_context`, `get_periodization_plan`, `search_drills`.
> - Citation gate: markers in answers resolve to library items or Crossref-registered DOIs; others are shown as removed. Deterministic APA / Vancouver formatter.
> - `/assistant/library`: add sources by DOI (Crossref metadata), coaching notes (organisation / private).
> - Athlete names typed by the user are replaced on the server before anything is sent.
>
> **A.2 (next):** PDF upload with cited reading and appraisal drafts, RIS/BibTeX import, PubMed and OpenAlex connectors, embeddings + hybrid search (after AI-5), the evaluation harness with the reference set.


**Goal:** a useful assistant for the *Scientific Research* and *Water Polo Coach* contexts, with no personal data involved.

- Feature folders `assistant` and `knowledge`.
- `/assistant` route with the context selector (only the contexts without athlete data enabled).
- Orchestrator (manual tool loop, streaming, caching, refusal handling, budgets).
- `kb_*` tables with pgvector and RLS; ingestion (PDF upload, DOI or PMID import, RIS or BibTeX import); verification; appraisal drafts.
- Literature connectors (PubMed, Europe PMC, Crossref, OpenAlex). Citation gate. Deterministic reference formatter.
- `search_drills`, `get_periodization_plan` and `get_team_context` (team-level, no individual data).
- Evaluation harness; reference cases for research and coaching knowledge; red-team cases for injection.
- Messages in `el.json` and `en.json`; docs updated.

**Exit:**
- research cases pass the citation gates;
- Isidora rates the literature summaries as useful;
- pgTAP and vitest are green.

### Phase B: measurement and analytics foundations (no AI)

**Goal:** the data quality the agent needs, useful to coaches on its own.

- `ergo_protocols` and conditions, equipment, attempt and quality columns; `ergo_reliability` (Data Requirements §3).
- A test–retest helper screen and TE / SWC calculation.
- Domain functions `typicalError`, `swc`, `trend`, `withinAthleteZ`, `matchMinutes`, `completedSwimVolume`, with tests.
- Ergometrics UI: protocol shown with each result; "within variability" markers on comparisons.
- Overload thresholds (1.3 / 1.5 / 3 sessions ≥ 8) moved from code constants to organisation configuration, with wording "monitoring flag", reviewed against the literature from Phase A.

**Exit:** migrations applied with backup; `npm run check` green; head coach accepts the screens.

### Phase C: coaching contexts on synthetic data

**Goal:** the full coaching assistant, proven on synthetic data.

- Pseudonymiser and browser re-identification.
- Athlete and team tools (Tools & Permissions §2, the "Now" rows); context and role policies; `ai_tool_calls` audit; `ai_recommendations` drafts and the recommendation card with "open in session editor".
- Contextual entry points from the periodisation week, athlete profile, match review and ergometric session.
- Full reference set and red-team set on the synthetic fixture team; consistency runs.

**Exit:**
- all gates pass;
- ≥ 80 % of reference recommendations rated useful and appropriate by Isidora;
- no permission leaks.

### Phase D: coaching contexts on real data (requires AI-1)

**Goal:** the coaching assistant used with the Κορασίδες data.

- Turn on the coaching contexts for the real-data machine, behind the kill switch.
- A short pilot (4 weeks) with weekly review of sampled conversations.
- Retention jobs active. AI tables included in `db:backup`.

**Exit:** pilot review; no safety or privacy incidents; decision to continue.

### Phase E: sleep and wellness module (requires AI-2)

**Goal:** the data foundation for the Sleep & Recovery context.

- `wellness_instruments`, `wellness_entries`, `sleep_records`, `wellness_consents` with RLS and pgTAP.
- Staff entry screens; consent checks on insert; referral prompts.
- `get_sleep_and_wellness_history`, `analyze_sleep_load_relationship`; sleep evaluation cases with planted and null relationships.

**Exit:** gates pass; DPO sign-off on the implementation.

### Phase F: PhD workspace with research data (requires AI-3)

**Goal:** research projects, datasets and analysis.

- The `research` schema, roles and RLS; projects; library and review tables; PRISMA records.
- Export gate with second approver and consent checks.
- `analyze_research_dataset` (descriptives in-app); script generation for R and Python; analysis log (exploratory vs confirmatory).
- Writing workspace with citation keys and AI-assistance log.

**Exit:** ethics checklist complete (Research Workspace §9); supervisor review of the workspace.

## 3. Suggested order of work

| Track | Can start | Depends on |
|---|---|---|
| Phase 0 (governance) | Now | Club, DPO, university |
| Phase A | After this review | AI-5 (embeddings), AI-6 (budget), Anthropic account |
| Phase B | After this review | AI-4 |
| Phase C | After A (orchestrator) and B (analytics) | — |
| Phase D | After C | AI-1 |
| Phase E | After C | AI-2 |
| Phase F | After A | AI-3 |

## 4. Definition of done (every phase)

- RLS on every new table, per-command policies, pgTAP tests.
- Domain functions with vitest tests; evaluation cases for every new tool.
- No hardcoded UI text: keys in `messages/el.json` and `messages/en.json` (and `el.male.json` where gendered).
- Synthetic data only in git; no real names, emails or keys committed.
- `npm run check` and `npm run format:check` green; migrations run with `db:backup` + `db:migrate` on the local real-data machine.
- Decisions recorded in `docs/00-README.md`; these AI documents updated.

## 5. Open questions for the review

1. Is the phase order right? In particular, should Phase A (knowledge only) come first, so the assistant is useful before any approval?
2. Who in the club approves research exports (the second approver)?
3. Is a knowledge-only assistant acceptable as the final state if AI-1 is not approved?
4. Which validated sleep instruments does the PhD protocol intend to use? That decides the shape of `wellness_instruments`.
5. Does Isidora's university provide programmatic access (API keys) to Scopus, Web of Science or SPORTDiscus?
6. Should assistant coaches see individual wellness data, or only flags?
