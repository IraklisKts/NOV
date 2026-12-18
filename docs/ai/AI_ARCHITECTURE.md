# NOV AI Sports Science Assistant: architecture

**Status:** Draft proposal for review, 2026-12-18.

## 1. Starting point (audit summary)

| Aspect | Current state | Consequence for the AI design |
|---|---|---|
| App | Next.js 16 App Router, React 19, TypeScript strict. Feature folders `src/features/<x>/{components,server/{queries,actions}.ts,domain}` | The assistant is a new feature folder `src/features/assistant` (and `src/features/research`). No separate service |
| Data | Supabase Postgres with RLS on every table. Per-command policies and pgTAP tests. Helpers `app.can_view_team_season`, `can_coach_team_season`, `can_manage_team_season`, `can_view_athlete`, `can_record_team_season`, `can_verify_team_season` | Tools reuse the user's session and these helpers. **No new authorisation model** |
| Service role | `@/lib/supabase/admin`, restricted by ESLint to admin server actions | The assistant never imports it (lint rule extended to `src/features/assistant/**`) |
| Deterministic analytics | Pure, unit-tested domain functions: `athleteLoad` (session-RPE, acute:chronic), `weeklyLoad`, attendance `summarise`, `computeCss`, `computeRsa`, `improvement`, `targetLevel`, `playerStats`, `teamStats` | Analytics tools wrap these functions. New statistics (typical error, smallest worthwhile change, trend) are added the same way, with tests |
| Audit | `public.audit_log` with `app.audit_row` triggers on core tables | AI tool calls get their own append-only log (§7) |
| Deployment today | Single machine, **local real-data mode** (decisions log 2026-12-04). Club approval of real-data processing pending (Q1) | Any call to an external AI provider sends data off that machine. This is the main governance gate (§6) |
| i18n | next-intl, Greek default | Prompts are written in English. The agent answers in the user's locale |

## 2. Approach: Messages API with a server-side tool loop

**Decision proposed:** use the Anthropic **Messages API** through the official TypeScript SDK (`@anthropic-ai/sdk`). The agent loop runs on the NOV server, in a Next.js route handler that streams the answer.

Why this approach rather than Anthropic-hosted Managed Agents:

1. **Tools must run with the coach's own Supabase session**, so that RLS decides what the agent can see. That session exists only in the NOV server.
2. **Data residency and retention:** Managed Agents keeps session history at the provider until deleted and is not eligible for zero data retention. Athlete data of minors argues for the smallest possible footprint at the provider.
3. **Human-in-the-loop:** the documentation recommends the manual loop when you need approval steps, custom logging and conditional execution. All three are required here.
4. It fits the current deployment: one Next.js app, with no extra infrastructure.

**Model:** `claude-opus-5-5`, with adaptive thinking (it cannot be switched off on this model). Effort is set per context:

| Context | Effort |
|---|---|
| Coach, Match Analysis | `medium` |
| Athlete Performance, Training Planner | `high` |
| Scientific Research, PhD Workspace | `high` (raise to `xhigh` only if the evaluation shows a gain) |

The server-side refusal fallback (`fallbacks: "default"`) is enabled. A refusal is shown to the user as such and never silently retried with different data.

```
Browser (/assistant)                 NOV server (Next.js route handler)                  External
──────────────────────               ────────────────────────────────────               ─────────
context selector, chat  ──POST──▶   1 authenticate (Supabase session)
data-used panel        ◀──stream──  2 load workspace policy (tools, effort, prompt)
recommendation cards                3 pseudonymise the user's message (names → codes)
                                    4 Messages API call  ─────────────────────────▶  Anthropic API
                                    5 tool_use? → validate input (zod) → permission
                                      check (context + role) → run tool with the
                                      user's session (RLS) → deterministic analytics
                                      → pseudonymise the result → audit log
                                      → tool_result  ─────────────────────────────▶
                                    6 stream the answer, re-identify codes → names
                                      in the browser only
                                    7 store conversation, tool calls, sources
                                      ├─ Supabase (RLS)
                                      ├─ pgvector knowledge base
                                      └─ literature APIs (PubMed, Europe PMC,
                                         Crossref, OpenAlex) ─────────────────────▶  public APIs
```

### 2.1 The loop

- A **manual tool loop**, not the SDK tool runner. Each iteration:
  - validates the tool input against its zod schema; tools are declared with `strict: true`;
  - checks that the tool is allowed in the current context and for the user's role;
  - runs the tool;
  - writes the audit record;
  - returns all `tool_result` blocks of one turn in a single user message.
- Limits: at most 12 tool calls per user turn, and a task budget for research tasks. When a limit is reached, the agent says so.
- Responses are always read by field: check `stop_reason` first (`refusal`, `max_tokens`, `pause_turn`), then the content.
- Streaming is used for every request, with `eager_input_streaming` on client tools. Truncated or invalid tool input returns an error `tool_result` and never runs the tool.

### 2.2 Prompt layout and caching

Request order, from most stable to least stable:

| Order | Block | Contents |
|---|---|---|
| 1 | `tools` | The full tool list, in a fixed order. Tools not allowed in the active context are still declared, so the cached prefix stays the same; their permission check refuses calls |
| 2 | `system` | Agent identity, scientific conduct rules, safety rules, evidence labelling, output formats. Frozen and versioned in git (`src/features/assistant/prompts/*.md`) |
| 3 | `messages` | The conversation |

- **Context switch:** a **mid-conversation system message** names the new context and its rules. The cached prefix stays valid, and the instruction keeps operator authority.
- **Caching:** the stable prefix is cached. `usage.cache_read_input_tokens` is monitored, and a zero hit rate is an alert.
- **Long conversations:** server-side compaction (beta) keeps them within the context window. Compaction blocks are stored and replayed unchanged.

### 2.3 Structured outputs

- Recommendations (Product Requirements §5) and literature extraction records (Knowledge Base §3) use **structured outputs** (`output_config.format`) with JSON schemas kept next to the zod types.
- Free conversation stays free text.
- Citations come from the document blocks (`citations: {enabled: true}`) when the agent quotes an uploaded paper. That feature cannot be combined with structured outputs, so extraction runs in two steps: first cited reading, then structured extraction.

## 3. Components

| Component | Location | Responsibility |
|---|---|---|
| Assistant UI | `src/app/(app)/assistant/**`, `src/features/assistant/components` | Chat, context selector, data-used panel, recommendation cards, re-identification of codes |
| Route handler | `src/app/api/assistant/route.ts` | Authenticate, stream, enforce budget |
| Orchestrator | `src/features/assistant/server/orchestrator.ts` | Tool loop, context policy, retries, refusal handling |
| Tool registry | `src/features/assistant/tools/*` | One file per tool: zod schema, description, allowed contexts and roles, handler |
| Analytics | `src/features/*/domain` (existing) plus `src/features/assistant/domain/stats.ts` | Deterministic numbers, unit-tested |
| Pseudonymiser | `src/features/assistant/server/pseudonym.ts` | Per-conversation codes for athletes, staff and opponents; outbound redaction (§6) |
| Knowledge base | Supabase tables `kb_*` with `pgvector` (Knowledge Base §2) | Retrieval of science and coaching knowledge |
| Literature connectors | `src/features/assistant/server/literature/*` | PubMed E-utilities, Europe PMC REST, Crossref REST, OpenAlex. Verified metadata only |
| Document ingestion | Server action, then a background job | PDF to text, chunks, embeddings, metadata extraction |
| Research workspace | `src/features/research`, separate tables and roles (Research Workspace §4) | Projects, datasets, analyses |
| Conversation store | Tables `ai_conversations`, `ai_messages`, `ai_tool_calls`, `ai_recommendations` | History, audit, drafts. Owner-only RLS |

## 4. Literature search

The agent never answers "what does the evidence say" from memory alone. The flow:

1. `search_scientific_literature` queries PubMed (E-utilities) and Europe PMC (the full-text open-access subset). It enriches the results with Crossref (DOI, journal, year) and OpenAlex (citations, open-access location).
2. Every DOI shown to the user has been resolved by Crossref or doi.org in the same session. A reference that cannot be resolved is marked *unverified* and is never formatted as a citation.
3. SPORTDiscus, Scopus and Web of Science need institutional licences and API keys. They are supported later through Isidora's university access, **if** its terms allow programmatic use. Until then they are searched manually and the results are imported (RIS or BibTeX).
4. The Anthropic `web_search` server tool, restricted with `allowed_domains` to publisher and registry sites, is a **secondary** source for grey literature and news. Its results are labelled as such.

## 5. Knowledge base and retrieval

See [AI_KNOWLEDGE_BASE.md](AI_KNOWLEDGE_BASE.md):

- `pgvector` in the same Supabase project.
- Hybrid retrieval: vector similarity plus Postgres full-text search, Greek and English, accent-insensitive like the existing search.
- Reranking by evidence relevance (population, design, recency).

Anthropic does not provide an embeddings endpoint, so an embeddings provider must be chosen (decision AI-5).

## 6. Privacy architecture

Data leaves the machine or the EU only as described here. Everything else stays in Supabase.

| Data | Sent to the model provider? | How |
|---|---|---|
| Scientific literature, coaching knowledge, drill library, periodisation plan, team-level aggregates | Yes | As is |
| Individual operational data (load, attendance, tests, match stats) | Only after decision **AI-1**, and only **pseudonymised** | Athlete UUIDs become per-conversation codes (`ATH-07`). Names, surnames and exact dates of birth are never sent. Age goes as a band (for example "15–16") and the position as is. Free-text notes are **not** sent unless a coach explicitly attaches them, and then they are scanned for names |
| Sleep, wellness, physiological data | Only after decision **AI-2**, in pseudonymised and aggregated form | Same mechanism. Daily values only when needed for a within-athlete analysis the coach explicitly asks for |
| PhD research datasets | Only after **AI-3**, de-identified | Research Workspace §5. Statistical code runs in a sandbox (Anthropic code execution or locally) on de-identified files only |

Further rules:

- **Re-identification happens in the browser.** The server streams codes, and the client maps codes to names with a map it received from an RLS-protected query.
- **Provider terms:** commercial API with no training on inputs. Inference geography and retention are configured as far as the provider allows: `inference_geo` where available, and zero data retention if the organisation qualifies. Retention, location and the data processing agreement are part of the DPIA. Features that require retention, such as Managed Agents and message threads, are not used.
- **Keys:**
  - `ANTHROPIC_API_KEY` and the embeddings key live only in server environment variables.
  - Local development uses `ant auth login` instead of a key in `.env`.
  - The keys are never prefixed `NEXT_PUBLIC_`.
- **Kill switch:** `platform_settings.ai_enabled` and a per-organisation switch. When off, the assistant UI is hidden and the route handler refuses all requests.

## 7. Persistence and audit

| Table | Contents | Access (RLS) | Retention |
|---|---|---|---|
| `ai_conversations` | owner, context, team season, title, model, created/updated | Owner only. Club admin sees metadata, not content | 12 months, then deleted (proposal) |
| `ai_messages` | role, content blocks (with codes, not names), token usage | Owner only | With the conversation |
| `ai_tool_calls` | tool, validated input, result summary, row counts, duration, permission decision | Owner; club admin (metadata) | 24 months (accountability). Append-only |
| `ai_recommendations` | structured recommendation, status (draft / accepted / dismissed), the coach's edits | Coaches of the team season | With the team season |
| `ai_usage` | tokens and cost per user per day | Owner; club admin | 24 months |

Every table follows the project's rules: RLS on, per-command policies, pgTAP tests.

## 8. Deterministic analytics

Rule: the model never computes a number that is shown to a user. It asks a tool, and the tool returns:

- the value;
- its unit;
- `n`, the number of observations;
- the method name (for example `session_rpe_load_v1`);
- any warnings (for example `insufficient_history`, `protocol_mismatch`).

New functions go in `domain/` files with vitest tests, like the existing `athleteLoad` and `computeRsa`:

- typical error and smallest worthwhile change from repeated tests;
- trend slope with a confidence interval;
- within-athlete z-scores;
- descriptive correlations with `n` and a CI.

Mixed-effects models and other inferential statistics for the PhD run in R or Python outside the app (Research Workspace §5).

## 9. Failure behaviour

| Failure | Behaviour |
|---|---|
| Model API unavailable | The assistant says it is unavailable. The rest of the app is unaffected |
| Tool error | Error `tool_result` → the agent explains what it could not read |
| Missing data | The tool returns `n = 0` or a `warning`, and the agent must say so instead of filling the gap |
| Budget exceeded | The request is refused with the remaining budget shown |
| Refusal | Shown as a refusal with the category. No retry with altered input |

## 10. Rejected alternatives

| Alternative | Why not |
|---|---|
| Several separate agents or chatbots | The brief requires one agent. Separate agents would also duplicate knowledge and drift apart |
| Managed Agents (Anthropic-hosted loop and sandbox) | Tools need the user's Supabase session; provider-side session history for minors' data; not eligible for zero data retention |
| Giving the model SQL access | Bypasses the tool-level permission model, makes pseudonymisation impossible, and makes errors hard to audit |
| Fine-tuning on club data | Not needed for the use case and a privacy risk. Retrieval keeps knowledge current and citable |
| Model-computed statistics | Not reproducible or testable (brief §9) |
