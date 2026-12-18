# NOV AI Sports Science Assistant: PhD research workspace

**Status:** Draft proposal for review, 2026-12-18.
**Research subject:** female water polo athletes, sleep and training (Isidora's PhD).

## 1. Purpose

The PhD workspace is the research side of the same assistant. It supports:

- literature search and appraisal;
- review tables and gap analysis;
- hypotheses and protocol design;
- data management and analysis planning;
- reproducible analysis;
- academic writing in Greek and English.

It is a **research assistant, not a substitute for the researcher's judgement** (brief §6F). The researcher owns every conclusion.

## 2. Separation of operational and research data

| | Operational (club) data | Research data |
|---|---|---|
| Purpose | Coaching the team | Answering pre-registered research questions |
| Legal basis | Club's processing (pending approval, Q1) | Research consent and ethics approval (decision AI-3) |
| Controller | The club | The university and the researcher, per the ethics approval |
| Identity | Named athletes | Pseudonymous participant IDs (`P001…`). The key is held outside the platform, or in a sealed table only the principal investigator can read |
| Storage | `public.*` tables | Separate `research` schema; separate storage bucket |
| Access | Team staff via `team_staff` roles | Research project members via `research_members` |
| AI access | Operational contexts | PhD Workspace context only |

**Rule:** no AI tool reads across this boundary. The two schemas share no foreign keys, so `research.*` never references `public.athletes`.

## 3. From club data to research data: the export gate

Using club data in the PhD is possible only through a recorded **research export**, never automatically (brief §7):

1. The researcher creates an **export request**, which states:
   - the project;
   - the ethics approval reference (number, committee, valid until);
   - the variables;
   - the date range;
   - the participants.
2. The platform checks that every participant has an active **research consent** (and guardian consent for minors) for that project and scope. Participants without one are excluded and listed.
3. A second person approves it: the club's data protection contact, or another designated approver.
4. The export runs as a security-definer function with an audit record:
   - it replaces athlete IDs with project participant IDs;
   - it drops names and DOB (age in months at measurement only if the protocol requires it);
   - it coarsens dates to study days relative to each participant's start;
   - it writes to `research.dataset_versions`.
5. Withdrawal of consent triggers deletion of that participant's rows in future dataset versions. Already published results are handled per the ethics approval.

Data collected **only for research** (for example a study-specific sleep diary) goes straight into the research schema and never touches operational tables.

## 4. Data model (research schema)

| Table | Contents |
|---|---|
| `research.projects` | Title, aims, research questions, hypotheses (versioned), status, ethics approval (reference, committee, dates, document), data-management plan reference |
| `research.members` | Project, user, role (`pi`, `supervisor`, `co_researcher`, `analyst`, `viewer`) |
| `research.participants` | Participant code, consent status and scope, guardian consent, withdrawn_at. **No name.** |
| `research.instruments` | Measures used in the study with version and reference (shared design with `wellness_instruments`) |
| `research.dataset_versions` | Immutable dataset snapshots: variables (codebook in jsonb), row count, created_by, source (`export` / `upload` / `collection`), checksum, file in a private bucket |
| `research.analyses` | Analysis plan (exploratory or confirmatory, pre-registration link), scripts, environment (R or Python versions, packages), outputs, linked dataset version |
| `research.library` | Project view on `kb_sources` (visibility `project`) plus private annotations |
| `research.review_tables` | Literature review matrices: rows are `kb_sources` ids, columns are user-defined fields with cited values |
| `research.drafts` | Chapter outlines and text with citation keys |

RLS: everything is visible to project members only, by role. pgTAP tests prove that no operational role reaches `research.*` and no research role reaches operational tables.

## 5. Analysis

**Principle:** reproducible, inspectable, never invented.

- **In-app descriptive analytics** (deterministic TypeScript, tested):
  - counts, means and SDs, medians and IQRs;
  - missingness by variable and by participant;
  - distributions and simple plots;
  - test–retest reliability (TE, ICC with CI);
  - within-participant correlations.
- **Inferential and longitudinal models** (repeated measures, mixed-effects models, regression): the agent **proposes** candidate approaches, explains their assumptions, and assesses whether the data fits them (number of participants and observations, missingness, distribution, nesting). Then it **writes R or Python scripts**, stored in `research.analyses`, which the researcher runs. Two ways to run them:
  1. Locally, in the researcher's own R or Python environment. This is the default: the data never leaves her control.
  2. In the Anthropic code-execution sandbox, **only** for de-identified dataset versions and only after decision AI-3 allows it.
- Every analysis records:
  - dataset version;
  - script;
  - environment;
  - outputs;
  - whether it was **exploratory or confirmatory**;
  - whether it was pre-registered.
- The agent never edits data values. Data cleaning steps are scripts with a log of every change.

Expected limitation: one team gives a small sample, so the agent stresses within-athlete designs, effect sizes with confidence intervals, and the limits of generalisation.

## 6. Literature support

- Search, verification, appraisal and storage follow [AI_KNOWLEDGE_BASE.md](AI_KNOWLEDGE_BASE.md). Project libraries have `visibility = project`.
- **Review tables:** the agent fills cells from cited passages of the paper (document citations). Every cell shows the cited text on hover. Unfilled cells stay empty, never guessed.
- **Gap analysis:**
  - population coverage (for example adolescent female water polo vs adult male);
  - measures used;
  - designs;
  - contradictions.
  Each gap points to the papers that define it.
- **Systematic reviews:** a PRISMA-style record of searches (database, query string, date, hits), screening decisions with reasons, and the flow numbers. Screening is the researcher's decision; the agent only drafts suggestions with reasons.

## 7. Writing support

- Chapter structures (introduction, literature review, methods, results, discussion) with the institution's template where provided.
- Every drafted sentence that states a finding carries a citation key. The deterministic formatter renders APA, Harvard or Vancouver.
- Drafts are labelled **AI-assisted draft** in the workspace. Final text is the researcher's; academic-integrity rules of the university apply, and the workspace keeps a log of AI assistance that can be disclosed if required.
- Greek and English academic register. Terminology lists per project (for example «εγκάρσια κολύμβηση» vs "eggbeater kick").

## 8. Moving between research and coaching

A typical flow:

1. *"Research what the evidence says about sleep and repeated sprint performance in adolescent female athletes."* (Scientific Research context)
2. *"Based on this evidence and our latest team data, what should we monitor in the next block?"* (switch to Training Planner)

The research **findings** (summaries with references) carry over, because they are knowledge. Research **datasets** do not. In the planner, the agent uses only operational data the coach can see, and cites the research for the rationale. The context switch is shown in the conversation.

## 9. Ethics checklist (before any real research data)

- [ ] Ethics committee approval (reference stored in the project)
- [ ] Participant information sheets and consent forms (athlete and guardian, Greek)
- [ ] Data-management plan: storage, access, retention, destruction, key management
- [ ] DPIA covering the AI provider, embeddings provider and storage locations
- [ ] Data processing agreement with every external processor
- [ ] Withdrawal procedure tested
- [ ] Rules for reporting incidental findings (for example a sleep concern): refer, do not diagnose
