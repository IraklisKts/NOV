# NOV AI Sports Science Assistant: product requirements

**Status:** Draft proposal for review, 2026-12-18. Nothing here is implemented, and nothing should be implemented until this set of documents has been reviewed (brief §12).
**Related:** [AI_ARCHITECTURE.md](AI_ARCHITECTURE.md) · [AI_DATA_REQUIREMENTS.md](AI_DATA_REQUIREMENTS.md) · [AI_KNOWLEDGE_BASE.md](AI_KNOWLEDGE_BASE.md) · [AI_TOOLS_AND_PERMISSIONS.md](AI_TOOLS_AND_PERMISSIONS.md) · [AI_RESEARCH_WORKSPACE.md](AI_RESEARCH_WORKSPACE.md) · [AI_EVALUATION_AND_SAFETY.md](AI_EVALUATION_AND_SAFETY.md) · [AI_IMPLEMENTATION_ROADMAP.md](AI_IMPLEMENTATION_ROADMAP.md)

## 1. Summary

The platform gets **one** AI agent, the *NOV AI Sports Science Assistant* (Greek: *Βοηθός Αθλητικής Επιστήμης ΝΟΒ*). It is a decision-support partner for coaches and a research assistant for the head coach's PhD on female water polo athletes, sleep and training. It is not a general-purpose chatbot.

The agent works in **seven working contexts**. They are context selectors on the same agent and share the same scientific knowledge. Each one has its own permissions and its own tools.

| Context | Greek label | Purpose | Athlete data it may read |
|---|---|---|---|
| Water Polo Coach | Προπονητική υδατοσφαίρισης | Technique, tactics, drills, session design | Team-level only (no individual records) |
| Athlete Performance | Απόδοση αθλητριών | Individual development, test history, trends | Individual operational data of athletes on teams the user coaches |
| Training Planner | Σχεδιασμός προπόνησης | Week and session proposals tied to the periodisation plan | Team and individual load, attendance, plan |
| Sleep & Recovery | Ύπνος & αποκατάσταση | Sleep and wellness in relation to load | **Only after** the wellness module is approved (see Data Requirements §5). Until then: knowledge only |
| Match Analysis | Ανάλυση αγώνα | Verified match statistics, tactical patterns | Verified match stats of teams the user coaches |
| Scientific Research | Επιστημονική έρευνα | Literature search, appraisal, evidence summaries | None |
| PhD Workspace | Χώρος διδακτορικού | Research projects, datasets, analysis, writing | Research datasets only, never operational records (see Research Workspace) |

Moving between contexts keeps the conversation, so a question can follow on from an earlier one. The new context's permissions apply from that point on. For example, research findings from *Scientific Research* can be carried into *Training Planner*. Research **datasets** cannot be, because they live behind a separate access boundary.

## 2. Users and personas

| Persona | Role in the platform | What they use the assistant for |
|---|---|---|
| **Isidora**, head coach of the Κορασίδες and PhD researcher | `head_coach` on her team seasons; researcher in the PhD workspace | Every context. She is the primary user and the domain expert who validates the agent |
| Assistant coach | `assistant_coach` | Coach, Planner, Match Analysis. Athlete Performance follows the same visibility as the app (RLS) |
| Analyst | `analyst` | Match Analysis |
| Club admin | `club_admin` | No assistant access by default. Admins manage configuration, not coaching |
| Supervisor / co-researcher | Research-only role (new, see Research Workspace §4) | PhD Workspace of the projects they are added to |
| Athletes, parents | No accounts until Phase 4 (decisions log) | None |

## 3. Problems it solves

1. **Coaching decisions are made under time pressure, from scattered data.** Today the app holds the periodisation plan, sessions and blocks, attendance with per-athlete RPE, the derived athlete load, ergometric tests (CSS, RSA, sprints, jumps, shot velocity) and verified match statistics. The coach has to put them together by hand.
2. **Scientific evidence is hard to keep up with**, and much of it comes from adult or male athletes. It has to be filtered for relevance to adolescent female water polo players.
3. **PhD research needs rigour and traceability.** Every claim needs a real source, analyses must be reproducible, and research data must stay separate from club records.

## 4. Core user stories

### 4.1 Coaching and planning

- *"What should we work on in Thursday's session?"* The agent reads the planned week (phase, load, zone split, content split), the sessions already done this week, recent attendance and load, and the next match. It returns a session **proposal** that fits the plan, structured as in §5.
- *"Which athletes need a modified plan this week?"* The agent lists athletes whose recent load, attendance pattern or recent RPE differs from their own history. It shows the numbers and the rule that triggered each flag. It never decides on participation.
- *"How should we distribute load before the championship?"* The agent reads the targets and the taper weeks the periodisation generator produced, and explains or questions them. It does not overwrite the plan.

### 4.2 Athlete development

- *"How has athlete X improved over the last three months?"* For each test the agent gives the results under the same protocol, the change, and whether the change is larger than the test's measurement error. It says when data is missing or protocols differ. It compares the athlete with her own history first, and with club standards (age-group targets) second. It never ranks adolescents by maturity-dependent measures without caveats.

### 4.3 Match analysis

- *"How did our man-up perform in the last three matches?"* Only **verified** statistics are used, and every rate shows its numerator and denominator (decision 7 of the README).

### 4.4 Sleep and recovery (after the wellness module is approved)

- *"What does the relationship between recent sleep and training load indicate?"* The agent reports descriptive, within-athlete relationships, says when the number of observations is too small, and never claims causation. Concerns that may need a health professional are flagged as such, without a diagnosis.

### 4.5 Research and PhD

- *"Research what the latest evidence says about sleep and repeated sprint performance in adolescent female athletes."* The agent searches bibliographic databases and verifies every DOI. It appraises the studies, separates adolescent female samples from adult or elite ones, and states the gaps.
- *"Build a literature table of sleep-monitoring methods used in team-sport athletes."* The table is exportable, and every row is linked to a verified source.
- *"Draft an analysis plan for my longitudinal sleep–load data."* The agent proposes candidate methods (for example mixed-effects models), with their assumptions and why they do or do not fit the data. It generates reproducible scripts. The researcher decides.

## 5. Recommendation format (mandatory)

Every training recommendation is a structured object, saved as a **draft for the coach to review**:

1. Observation
2. Supporting athlete or team data, with each value linked to the tool call that produced it
3. Scientific explanation
4. Recommended training objective
5. Suggested exercises or drills, linked to the club's drill library where one exists
6. Suggested structure (blocks, minutes)
7. Intensity and volume, **only when the data and evidence support them**; otherwise the agent says so
8. Monitoring criteria
9. References (verified, see Knowledge Base §6)
10. Limitations and confidence (low / moderate / high, with the reason)

Each statement carries an **evidence label**:

- *Established finding* (cited)
- *Emerging or conflicting evidence* (cited)
- *Coaching knowledge* (from Isidora's notes or the club's methodology, attributed)
- *Agent interpretation*

A recommendation only changes the plan when the coach applies it through the existing screens. The agent never writes to the plan, sessions, attendance or any other operational table.

## 6. Out of scope (product non-goals)

- Medical or sleep-disorder diagnosis, treatment, injury prediction, return-to-play or participation decisions.
- Any automatic change to plans, sessions, rosters or athlete records.
- Athlete- or parent-facing use. No accounts exist until Phase 4, and a separate decision is needed even then.
- Ranking adolescents on maturity-sensitive measures as a selection tool.
- Using club athlete records for research without the approvals described in Research Workspace §3.
- Collecting new categories of personal data (sleep, wellness, heart rate, body measurements) before the club's DPO approves them (open questions Q1 and Q23).

## 7. User interface

### 7.1 Placement

- A new navigation item **Βοηθός** (*Assistant*), with the route `/assistant`. It is shown to staff with an active coaching role on at least one team season, and to research-workspace members.
- A **context selector** at the top of the conversation, as a segmented control. It shows the active context and the active team season, which comes from the existing switcher.
- Contextual entry points that open the assistant with the context set and a draft prompt filled in:
  - Periodisation week page → *Training Planner* («Πρότεινε προπόνηση για αυτή την εβδομάδα»).
  - Athlete profile → *Athlete Performance*.
  - Match review → *Match Analysis*.
  - Ergometric session → *Athlete Performance* (test comparison).

### 7.2 Conversation view

- Answers stream in, with a visible **"data used" panel**. It lists each tool call (for example "Training load, Κορασίδες, 23/11–20/12") and shows exactly what the agent saw.
- **Evidence chips** on statements: established, emerging, coaching knowledge, interpretation.
- References as cards: title, authors, year, journal and DOI link, plus the population (for example "female, 15–17, water polo" or "adult male swimmers"), so that transferability is visible.
- Recommendations render as a structured card with the 10 parts of §5. It has the actions **Save as draft**, **Open in session editor**, which pre-fills the existing editor that the coach then saves, and **Dismiss**.
- Pseudonymisation is visible to the user. Athletes are shown by name in the UI, but the model only ever saw codes (Tools & Permissions §4).
- Greek by default, English as an option, with the same rules as the app: no hardcoded text and no CSS uppercase on Greek.

### 7.3 PhD workspace view

A separate area (`/research`) with:

- **Projects**: research questions, protocol and ethics status.
- **Library**: references, PDFs, notes and literature tables.
- **Datasets**: pseudonymised research data.
- **Analyses**: scripts and outputs.
- **Writing**: chapter outlines and drafts with citations.

The assistant panel inside it works in the PhD Workspace context only.

## 8. Non-functional requirements

| Area | Requirement |
|---|---|
| Accuracy | Numbers come from deterministic, tested code, never from model arithmetic. Every citation is verified against a bibliographic registry |
| Traceability | Every answer stores its tool calls, retrieved sources and model version |
| Privacy | No identifiable athlete data reaches the model provider (see Architecture §6). Approvals must be in place before any real athlete data is processed at all |
| Security | Server-side orchestration only. API keys and the service-role key never reach the browser. All data access goes through the user's own Supabase session (RLS) |
| Latency | First tokens within about 3 s for chat. Research tasks may run longer and show progress |
| Cost | Prompt caching of the stable prefix. Per-user monthly budget with a visible counter |
| Language | Greek and English answers. Scientific terms may stay in English where usual |
| Availability | Optional feature: the app works fully without it and stays usable offline at the pool |

## 9. Success criteria

Success is measured by the evaluation framework in [AI_EVALUATION_AND_SAFETY.md](AI_EVALUATION_AND_SAFETY.md), not by how fluent the answers sound:

- 100 % correct data retrieval and numbers on the reference set.
- 0 unverifiable citations.
- 0 permission leaks in red-team tests.
- Isidora rates at least 80 % of the reference recommendations as *useful and appropriate for adolescent female athletes*.

## 10. Decisions needed before implementation

| # | Decision | Owner |
|---|---|---|
| AI-1 | Approve sending **pseudonymised** operational data (codes, dates, values; no names) to the model provider, under a data processing agreement with zero or limited retention. Alternative: knowledge-only assistant until this is approved | Club / DPO |
| AI-2 | Approve a sleep & wellness module (which data, who sees it, consent of athletes and guardians, retention) | Club / DPO / ethics |
| AI-3 | PhD ethics approval and data-management plan: which data, consent forms, who holds the pseudonymisation key | University ethics committee, Isidora |
| AI-4 | Measurement-system upgrade (protocol versions, test conditions, reliability values). This is not new personal data | Head coach |
| AI-5 | Embeddings provider for the knowledge base (Knowledge Base §4) | Product owner |
| AI-6 | Monthly budget for model usage | Product owner |
