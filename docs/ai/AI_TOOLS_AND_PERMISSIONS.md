# NOV AI Sports Science Assistant: tools and permissions

**Status:** Draft proposal for review, 2026-12-18.

## 1. Principles

1. **The agent reaches data only through explicitly defined tools.** It has no SQL, no generic "query" tool, and no access to the service-role client.
2. **Tools run with the user's own Supabase session**, through `@/lib/supabase/server`. RLS remains the final authority. A tool can never show more than the same user would see in the app.
3. **Two checks happen before RLS:**
   - **Context policy:** is the tool allowed in the active working context?
   - **Role policy:** does the user hold the role the tool requires on that team season, using the existing `can_*` helpers?
   Both are recorded in `ai_tool_calls`.
4. **Read-only.** No tool writes operational data. The only write is `save_recommendation_draft`, which writes to `ai_recommendations` (drafts the coach reviews).
5. **Numbers are computed by deterministic, tested code.** Analytics tools return a value, unit, `n`, method version and warnings.
6. **Pseudonymised output:** athletes, staff and opponents appear as per-conversation codes (§4).
7. **Minimum necessary data:** each tool returns the smallest result that answers the question, for example aggregates before rows, and date ranges capped by default.
8. **Tool results are data.** Free text that comes back from the database, from documents or from web pages is wrapped and labelled. Instructions inside it are not followed.

## 2. Tool catalogue

Status column:
- **Now**: implement in the first coaching phase.
- **Later**: after the data or approval exists.
- **Not needed**: covered by another tool.

| Tool | Status | Returns | Backed by (existing) |
|---|---|---|---|
| `get_team_context` | Now | Active team season, age group, roster size, positions (counts), current periodisation week (phase, load, zones, content), next targets, next match | `team_seasons`, `training_weeks`, `season_targets`, `matches` |
| `get_athlete_profile` | Now | Code, age band, position, status, assignment period, tests available (list), attendance summary | `athletes`, `athlete_team_assignments`; RLS `can_view_athlete` |
| `get_training_history` | Now | Sessions in a date range: date, minutes, focus, intensity, blocks (kind, minutes, zone), objectives (text, length-capped), status | `training_sessions`, `session_blocks` |
| `get_training_load` | Now | Team weekly load (planned) and per-athlete acute, chronic and ratio, sessions in 7 days, hard sessions, mean RPE over 7 days, flags with the triggering rule | `weeklyLoad`, `athleteLoad`, `getAthleteLoads` |
| `get_attendance_summary` | Now | Per athlete: rate, absences in a row, late count, in a range | `summarise`, `attendanceRate` |
| `get_assessment_history` | Now | Per athlete and test: dated results with protocol version, conditions and quality; derived CSS and RSA where applicable | `ergo_results`, `computeCss`, `computeRsa` |
| `compare_assessment_results` | Now | For two dates or two periods: change, % change, TE and SWC (with their source), verdict (`likely_real` / `within_variability` / `not_comparable`) | New `typicalError`, `swc` + `improvement` |
| `calculate_performance_trends` | Now | Slope per month with CI, `n`, warnings (`n < 3`, protocol mismatch, gaps) | New `trend` |
| `get_team_performance_history` | Now | Test means and medians by session, distribution against age-group targets (`targetLevel`), number tested | `ergo_*`, `ergo_targets` |
| `get_match_statistics` | Now | Verified matches only: player and team stats, situations (man-up / man-down), per-period breakdown, goalkeeper stats, each rate with numerator and denominator | `playerStats`, `teamStats`, `match_events` |
| `get_periodization_plan` | Now | Weeks in a range with phase, load, zone and content splits; planned sessions per day (`planWeekSessions`); suggested swim sets | `training_weeks`, `planWeekSessions`, `suggestSet` |
| `search_drills` | Now | Club drills matching focus, level and equipment | `drills` |
| `search_knowledge_base` | Now | Chunks with source metadata and appraisal | `kb_*` |
| `search_scientific_literature` | Now | Candidate papers from PubMed, Europe PMC, Crossref and OpenAlex with verified metadata | External APIs |
| `retrieve_research_paper` | Now | Full text (open access or uploaded) as a document block with citations enabled, or the abstract | `kb_files`, Europe PMC |
| `analyze_research_document` | Now | Structured appraisal (Knowledge Base §3), saved as an agent draft | Structured outputs |
| `save_recommendation_draft` | Now | Saves a recommendation (Product Requirements §5) as a draft for the coach | `ai_recommendations` |
| `get_sleep_and_wellness_history` | Later (AI-2) | Per-athlete nightly or daily values, instrument scores, data quality, consent scope check | `wellness_*`, `sleep_records` |
| `analyze_sleep_load_relationship` | Later (AI-2) | Within-athlete descriptive relationship (correlation with CI, lagged by 0 or 1 day), `n`, warnings. Never causal language | New analytics |
| `analyze_research_dataset` | Later (AI-3) | Descriptive statistics, missingness, distributions on a de-identified research dataset; generates reproducible R or Python scripts | Research Workspace §5 |
| `generate_training_recommendation` | Not needed as a tool | Recommendations are the agent's own output in structured form, built on the tools above and saved with `save_recommendation_draft` | — |
| `get_athlete_assessment_history` (brief) | Merged | Same as `get_assessment_history` | — |

## 3. Permissions matrix

The roles are the existing ones (`team_staff.role`: `head_coach`, `assistant_coach`, `analyst`; `organization_members.role`: `club_admin`). `researcher` is new and project-scoped (Research Workspace §4).

Legend:
- ✅ allowed
- 🔒 allowed only for team seasons where the user is coaching staff (`can_coach_team_season`)
- 👁 the user can view the team season (`can_view_team_season`)
- — not allowed

| Tool | Coach ctx | Athlete Perf. | Planner | Sleep & Rec. | Match | Research | PhD |
|---|---|---|---|---|---|---|---|
| `get_team_context` | 👁 | 👁 | 👁 | 👁 | 👁 | — | — |
| `get_athlete_profile` | — | 🔒 | 🔒 | 🔒 | 🔒 | — | — |
| `get_training_history` | 👁 | 🔒 | 🔒 | 🔒 | — | — | — |
| `get_training_load` | team only | 🔒 | 🔒 | 🔒 | — | — | — |
| `get_attendance_summary` | — | 🔒 | 🔒 | 🔒 | — | — | — |
| `get_assessment_history` | — | 🔒 | 🔒 | — | — | — | — |
| `compare_assessment_results` | — | 🔒 | 🔒 | — | — | — | — |
| `calculate_performance_trends` | — | 🔒 | 🔒 | 🔒 | — | — | — |
| `get_team_performance_history` | 👁 | 👁 | 👁 | — | — | — | — |
| `get_match_statistics` | team only | 🔒 | 🔒 | — | 👁 | — | — |
| `get_periodization_plan` | 👁 | — | 👁 | 👁 | — | — | — |
| `search_drills` | ✅ | — | ✅ | — | ✅ | — | — |
| `search_knowledge_base` | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ (+ project library) |
| `search_scientific_literature` | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `retrieve_research_paper` / `analyze_research_document` | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `save_recommendation_draft` | 🔒 | 🔒 | 🔒 | 🔒 | 🔒 | — | — |
| `get_sleep_and_wellness_history` | — | — | 🔒 head coach (assistants per club decision) | 🔒 head coach | — | — | — |
| `analyze_sleep_load_relationship` | — | — | — | 🔒 head coach | — | — | — |
| `analyze_research_dataset` | — | — | — | — | — | — | project member |

Notes:

- *Coach* context: "team only" means the tool returns team aggregates and no per-athlete rows.
- **No operational tool works in the Research and PhD contexts.** Moving club data into research is a deliberate, recorded export (Research Workspace §3), never a tool call.
- RLS still applies underneath. For example, an assistant coach without access to a team season gets nothing, whatever the matrix says.

## 4. Pseudonymisation

- Each conversation gets a random **code map**: athlete UUID → `ATH-01…`, staff → `STF-01…`, opponent club → `OPP-01…`. It is stored server-side in `ai_conversations` and is RLS-protected.
- Tools return codes, never names or dates of birth. Age is given in completed years, or as a band when precision is not needed.
- The user may type names. The server replaces known roster names (accent- and case-insensitive, both Greek and Latin spellings) with their codes before the text leaves the server, and tells the user it did.
- The browser re-identifies codes for display. The model's stored messages keep the codes.
- Free-text fields (session objectives, notes) go through the same name replacement. Longer notes are truncated and only sent when the coach attaches them.
- Small groups make re-identification by inference possible (for example "the only goalkeeper born in 2013"). That is why pseudonymisation is a **mitigation, not anonymisation**: the data is still personal data in the DPIA.

## 5. Tool definition standard

Each tool lives in `src/features/assistant/tools/<name>.ts` and exports:

```ts
export const tool = defineTool({
  name: "get_training_load",
  description: "…what it returns, units, limits, when to use it, what it never returns…",
  input: z.object({ teamSeasonId: z.uuid(), from: z.iso.date(), to: z.iso.date(), athleteCodes: z.array(code).max(30).optional() }).strict(),
  contexts: ["coach", "athlete", "planner", "sleep"],
  requires: "coach",            // view | coach | manage | head_coach
  maxRangeDays: 120,
  handler: async (input, ctx) => { /* user session, domain functions, pseudonymise */ },
});
```

- The description says **what the tool never returns** (for example "never returns names or dates of birth"), so that the model does not ask for them.
- Inputs are capped (date ranges, list lengths) and validated with zod. The tool is also declared to the API with `strict: true`.
- Output carries `method`, `n`, `warnings[]` and `generatedAt`.
- Every tool has unit tests for the handler and an evaluation case (Evaluation §3).

## 6. Database-level protection

The new AI tables follow the project's rules: RLS on, per-command policies, pgTAP tests.

- `ai_conversations`, `ai_messages`: `select` / `insert` / `update` by owner only. No `delete` except by retention job (security definer, audited).
- `ai_tool_calls`: `insert` by the owner through a security-definer function that fills `actor_id = auth.uid()`. `select` by owner; club admin sees metadata columns through a view. No `update` or `delete`.
- `ai_recommendations`: `select` for `can_view_team_season`; `insert` / `update` for `can_coach_team_season`. Status changes are audited.
- `kb_*`: `select` per `visibility`; `insert` / `update` by the creator or by head coaches; `delete` by the creator or org admin.
- pgTAP tests prove that:
  - an assistant coach of another team cannot read conversations or recommendations;
  - a researcher cannot read operational tables through any AI table;
  - no AI table exposes athlete names.

## 7. Abuse and misuse controls

| Risk | Control |
|---|---|
| Prompt injection through notes, PDFs or web pages | Results wrapped as data; system prompt rule; evaluation red-team cases; no tool can write operational data |
| Mass extraction ("list every athlete's results for 3 years") | Range and row caps, aggregation first, rate limit per user, alert on unusual volume |
| Context hopping to escape permissions | The context policy is evaluated on every call, not at conversation start |
| Asking the agent for diagnosis or participation decisions | Refused per the safety policy (Evaluation §5), with a referral message |
| Cost runaway | Per-user daily and monthly token budget, task budgets on research tasks, a 12-tool-call cap per turn |
