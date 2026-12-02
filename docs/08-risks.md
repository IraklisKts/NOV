# 08 — Technical Risks & Recommendations

Likelihood / Impact: L = low, M = medium, H = high.

| # | Risk | L | I | Mitigation |
|---|------|---|---|------------|
| R1 | **Processing minors' personal data without a proper legal basis** (GDPR, Greek Law 4624/2019; digital consent age 15 in Greece). The pilot squad is entirely minors (15–17). | M | H | Synthetic data only until the club formally signs off; pilot collects only six essential fields; photos off; contacts/guardians/notes deferred. Recommend a DPIA, a data processing agreement between the club and whoever operates the platform, documented consents, retention rules (03-database §9), restricted tables, EU hosting. Keep medical data out of scope. |
| R2 | **RLS mistake leaks data across teams/orgs** | M | H | Helper-function pattern, default deny, pgTAP tests per table and role (including cross-org), CI check that RLS is enabled everywhere, Supabase security advisor in CI, code review checklist. |
| R3 | **RLS performance** as data grows (policies run per row) | M | M | Indexed membership lookups, `stable` helper functions, `(select auth.uid())` pattern, `organization_id` denormalised, `EXPLAIN` tests on heavy queries, materialised stats. |
| R4 | **Offline live-match sync** losing or duplicating events | M | H | Append-only events with client UUIDs, idempotent insert, void instead of edit, persistent storage request on iPad Safari, visible sync status, export-to-file fallback, verification step before stats. Built in Phase 3 after a dedicated spike. |
| R5 | **Tactical board complexity** (touch gestures, performance on older iPads, animation, export) | M | M | Spike (M2.0) before committing; JSON frame schema with version; limit object counts; use Konva layers and caching; test on the club's actual tablets. |
| R6 | **Statistics not trusted** because recording is inconsistent | H | M | Canonical event model (no double counting), documented formulas, verified-only analytics, numerator/denominator always shown, recorder training, agreed edge-case rules. |
| R7 | **Low adoption at the pool** (too slow vs. paper/WhatsApp) | M | H | Involve coaches in every milestone demo; poolside-first UX; time-boxed tasks in acceptance criteria (attendance < 60 s); pilot on staging before production. |
| R8 | **Scope creep** — 12 modules is a large platform; match preparation already moved into Phase 1 | H | M | Strict phases, MVP acceptance criteria, backlog with explicit "later" bucket, change requests weighed against milestones. |
| R17 | **Pilot-specific assumptions leaking into code** (e.g. Korasides ages, a fixed roster size) | M | M | Age groups and competition rules are data; seeds are the only place Korasides appears; a test creates a second team and competition with different rules. |
| R9 | Library compatibility (Next.js major / React 19 / react-konva / next-intl / shadcn / Tailwind v4) | M | M | Pin exact versions at M1.1 after a compatibility check; Renovate for controlled upgrades; Konva client-only via dynamic import. |
| R10 | **Timezone / DST bugs** in recurring sessions | M | M | Store series times as local time + `Europe/Athens`; generate with tz-aware code; tests across DST boundaries. |
| R11 | Greek text search (accents, final sigma ς/σ) | M | L | `unaccent` + lower + custom normalisation of ς→σ in the generated search column; trigram index. |
| R12 | **Video storage cost** | M | M | Links to YouTube (unlisted)/Vimeo/Hudl until Phase 4; then evaluate dedicated video hosting (e.g. Mux, Cloudflare Stream) rather than Supabase Storage. |
| R13 | Single-developer bus factor | M | M | These docs + ADRs, typed code, tests, conventional commits, CLAUDE.md for AI-assisted continuity. |
| R14 | Use of club name/logo and athlete photos | L | M | Written permission from the club for branding; photo consent tracked per athlete (`photo_internal`). |
| R15 | Vendor lock-in to Supabase | L | M | It's standard PostgreSQL; SQL migrations and RLS are portable; auth is the main coupling — keep auth calls behind `lib/auth`. |
| R16 | Future multi-club needs (data separation, branding, billing) | L | M | `organization_id` everywhere from day one; per-org settings; billing explicitly out of scope until needed. |

## Recommendations

1. **Get the data-protection green light early** — it's the only item that can block a production launch regardless of code quality. Ask the club who is the data controller and whether a DPO is involved.
2. **Make Phase 1 small and solid.** Security, history-preserving data model and a fast attendance flow will earn adoption; fancy modules come after.
3. **Run the tactical-board spike at the end of Phase 1** (in parallel with hardening) so Phase 2 estimates are realistic.
4. **Agree the statistics rulebook with the coaches before building Phase 3** — formulas and edge cases in 03-database §8 are a proposal.
5. **Test on the real devices** the staff will use at the pool (which tablet? which phones?).
6. **Budget** roughly: Supabase Pro (~$25/month + usage) for production with backups/PITR, Vercel Pro (~$20/user/month) or an equivalent EU host, Sentry free/team tier, a domain. Staging can use the free tier.
7. **Keep athlete and parent accounts out of the system until Phase 4** (confirmed), when consent flows are ready — this reduces the privacy surface during the pilot.
