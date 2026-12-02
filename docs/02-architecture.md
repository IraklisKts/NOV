# 02 — System Architecture

## 1. Overview

A **modular monolith**: one Next.js application (App Router) organised by feature, backed by one Supabase project (PostgreSQL + Auth + Storage). PostgreSQL Row Level Security is the authorisation boundary; the Next.js server is a convenience layer, not the only gate.

```mermaid
flowchart LR
  subgraph Client["Browser / Tablet (PWA later)"]
    UI["React UI<br/>shadcn/ui + Tailwind"]
    KONVA["Tactical board<br/>react-konva (client only)"]
    IDB[("IndexedDB<br/>live-match event queue")]
  end

  subgraph Next["Next.js on Vercel (EU)"]
    RSC["Server Components<br/>(reads)"]
    SA["Server Actions<br/>(writes, Zod-validated)"]
    RH["Route Handlers<br/>(CSV/PDF export, sync endpoint)"]
    MW["Middleware<br/>session refresh + locale"]
  end

  subgraph Supabase["Supabase (EU region, Frankfurt)"]
    AUTH["Auth<br/>(invite-only, MFA)"]
    PG[("PostgreSQL<br/>RLS on every table")]
    ST[("Storage<br/>private buckets")]
    RT["Realtime<br/>(optional: live match)"]
  end

  UI --> RSC
  UI --> SA
  KONVA --> SA
  IDB -- sync --> RH
  RSC -- "user JWT" --> PG
  SA -- "user JWT" --> PG
  RH -- "user JWT" --> PG
  MW --> AUTH
  UI -- signed URLs --> ST
  RT -.-> UI
```

**Key principle:** every database call from the app uses the **user's JWT** (anon key + session), so RLS applies. The service-role key exists only in a few server-only admin operations (e.g. inviting a user via the Auth Admin API) and is never imported in code that can reach the browser (`import "server-only"` guard + lint rule).

## 2. Technology choices

| Concern | Choice | Notes |
|---------|--------|-------|
| Framework | Next.js 16.4 (App Router, Turbopack), React 19.3, TypeScript 5 strict | `cacheComponents` off (ADR 0014). Middleware is called **proxy** in Next 16 (`src/proxy.ts`). TypeScript 7 skipped until the Next.js tooling supports it. |
| Styling | Tailwind CSS v4 + shadcn/ui + Lucide | shadcn components are copied into the repo, so we own and theme them. |
| i18n | **next-intl** | Mature App Router support, ICU messages, typed keys. Greek is the default locale. |
| Data | Supabase via `@supabase/ssr` + `@supabase/supabase-js` | Typed with `supabase gen types typescript`. |
| Forms | React Hook Form + Zod (domain forms); plain `<form>` + Server Action + Zod (simple admin CRUD) | One Zod schema per form, re-validated in the server action; the database re-checks invariants. |
| Tables | TanStack Table (headless) inside shadcn Data Table | Sorting, filtering, pagination. |
| Charts | Recharts | Wrapped in our own chart components for consistent styling. |
| Tactical board | react-konva / Konva | Loaded with `next/dynamic` and `ssr: false`. |
| Dates | date-fns + date-fns-tz, `el` locale | All timestamps stored as `timestamptz`; displayed in Europe/Athens. |
| Calendar UI | Custom week/month grid on top of date-fns (evaluate FullCalendar only if needed) | Avoids a heavy dependency; FullCalendar's premium features are licensed. |
| Offline queue | Dexie (IndexedDB wrapper), Phase 3 | Only for live-match tracking at first. |
| PDF | Phase 1: browser print stylesheet. Phase 3: `@react-pdf/renderer` on the server | Konva frames exported to PNG and embedded. |
| Testing | Vitest (unit), Testing Library (components), **pgTAP via `supabase test db`** (RLS), Playwright (e2e) | RLS tests are mandatory for every table. |
| Quality | ESLint (next + typescript-eslint strict), Prettier, Husky + lint-staged, commitlint (conventional commits) | |
| CI | GitHub Actions: typecheck, lint, unit tests, DB tests against local Supabase, e2e on preview | |
| Hosting | Vercel (fra1 region) + Supabase (eu-central-1) | Data stays in the EU. |
| Monitoring | Sentry (EU), Vercel analytics (no personal data) | |

## 3. Layering inside the app

```
UI (app/ routes, components)          ← presentation only, no SQL, no business rules
   │ calls
Feature actions / queries             ← features/<x>/server/{actions,queries}.ts
   │ uses
Domain logic (pure TS)                ← features/<x>/domain/*.ts  (stats formulas, recurrence, lineup rules)
   │ persists through
Data access (Supabase client)         ← lib/supabase/{server,client}.ts + typed repositories
   │
PostgreSQL (constraints, RLS, triggers, views)
```

Rules:
- Components never call `supabase.from(...)` directly; they call a query function or a server action.
- Domain rules that must hold no matter which client writes (e.g. "starting seven = 1 GK + 6 field players", "attendance only for athletes on the roster") are enforced **in the database** (constraints, triggers or RPC functions) and duplicated in Zod for good error messages.
- Pure domain logic (stats calculation, recurrence expansion, frame interpolation) is framework-free and unit-tested.

## 4. Reads and writes

- **Reads:** React Server Components call `queries.ts` functions with the server Supabase client (cookies → user session). Results are typed DTOs.
- **Writes:** Server Actions validate with Zod, call Supabase (RLS applies), return a typed `ActionResult<T>` whose errors are translation keys, and `revalidatePath`.
- **Multi-step writes** that must be atomic (e.g. "generate 30 recurring sessions", "finalise match", "roll team over to next season") are PostgreSQL functions (`security invoker` so RLS still applies) called via `supabase.rpc`.
- **Client-side state:** URL search params for filters; React state for forms; TanStack Query only where we need client-side caching (live match, tactical board autosave).

## 5. Authentication

- Supabase Auth, email + password with **magic-link alternative**. No public sign-up: users are **invited** by a Club Admin (server action using the Auth Admin API with the service-role key, server-only).
- On first login the user sets a password and preferred language.
- **MFA (TOTP)** required for SUPER_ADMIN and CLUB_ADMIN; optional for coaches. RLS can check `auth.jwt()->>'aal' = 'aal2'` for admin-only tables.
- Sessions refreshed by Next.js middleware (`@supabase/ssr` pattern).
- Athlete and parent accounts (later phase) are linked to `athletes` / `guardians` rows by an admin, never self-claimed.

## 6. Authorisation (summary — full detail in [04-roles-permissions.md](04-roles-permissions.md))

- **Platform role:** `platform_admins` table (SUPER_ADMIN).
- **Organisation role:** `organization_members.role` (CLUB_ADMIN, or plain member).
- **Team-season role:** `team_staff.role` (HEAD_COACH, ASSISTANT_COACH, ANALYST) scoped to a team season.
- **Athlete / guardian:** link from `auth.users` to `athletes.profile_id` / `guardians.profile_id`.
- RLS policies call small `security definer` helper functions (e.g. `app.can_view_team_season(id)`), which keeps policies readable and fast (with indexes and `stable` functions).
- Roles are **not** stored in JWT custom claims at first (they change often and claims go stale until token refresh). If performance requires it later, we add a Custom Access Token Hook for org membership only.

## 7. Storage

| Bucket | Content | Access |
|--------|---------|--------|
| `athlete-photos` | Profile photos (resized to max 512 px, EXIF stripped). **Disabled in the pilot** until the club approves photo processing | Private; signed URLs (short TTL) for users who can view the athlete |
| `drill-media` | Drill images | Private to organisation |
| `tactic-exports` | Exported PNG/PDF | Private to organisation |
| `documents` | Consent forms, scouting attachments (later) | Private, restricted roles |

Path convention: `{organization_id}/{entity}/{entity_id}/{file}` so storage RLS policies can parse the org from the path.

## 8. Live match & offline strategy (Phase 3, designed now)

1. Every event gets a **client-generated UUID v7** (time-ordered) and a per-device sequence number.
2. Event is written to IndexedDB immediately (optimistic UI), then pushed to the server by a sync worker.
3. Server insert is **idempotent** (`insert ... on conflict (id) do nothing`).
4. Events are **append-only**. "Undo" creates a void record (`voided_at`, `voided_by`), never a delete → no update conflicts between devices.
5. Score and stats are derived from non-voided events; the UI recomputes locally from the queue.
6. Two devices on one match (e.g. coach + analyst) both append; ordering by `(period, clock_seconds, created_at)`.
7. Match finalisation requires connectivity and a review step that marks the log *verified*.
8. The live-match route is cached for offline use (service worker) in Phase 3; full PWA later.

## 9. Tactical board data model

- A play is stored as **JSON documents** (versioned schema, validated by Zod) per frame: tokens, drawings, annotations. Coordinates are in **metres** in a pool-relative system (origin at the centre of the pool), so the same play renders on 25 m and 30 m pools and on any screen size.
- Relational metadata (owner, folder, tags, attachments to matches/sessions) stays in normal tables.
- Undo/redo is client-side (command stack); autosave is debounced.
- `schema_version` in every document lets us migrate old plays.

## 10. Internationalisation

- Locales: `el` (default), `en`. **Implemented:** locale read from the `NEXT_LOCALE` cookie (no URL prefix, ADR 0015); the user's choice is also saved in `profiles.locale`.
- Message files: `messages/el.json`, `messages/en.json`, one file per locale with feature namespaces inside. A unit test checks both files have the same keys.
- Enum values (positions, attendance statuses, event types) are stored as stable English codes in the DB (`goalkeeper`, `present`) and translated in the UI.
- User-entered content (drill names, notes) is stored as written; we do **not** translate user content. Names support Greek and Latin (`first_name`, `last_name`, optional `first_name_latin`, `last_name_latin` for exports/federation forms).
- Search: PostgreSQL `unaccent` + `lower` on a generated column; trigram index (`pg_trgm`) for fuzzy name search in Greek.

## 11. Architectural Decision Records (ADRs)

Each ADR will live in `docs/adr/NNNN-title.md`. Initial decisions:

| # | Decision | Alternatives | Why / trade-off |
|---|----------|--------------|-----------------|
| 0001 | Modular monolith in one Next.js app | Microservices; separate API server | Small team, one domain. Feature folders give boundaries; can extract later. |
| 0002 | Supabase RLS is the authorisation boundary | Authorisation only in API layer | Defence in depth; safe for a future mobile app that talks to Supabase directly. Cost: policies must be tested carefully (pgTAP). |
| 0003 | `teams` + `team_seasons` split | One `teams` row per season | Keeps a stable identity for "Korasides" across seasons while history (roster, staff, matches) is per season. Slightly more joins. |
| 0004 | Restricted data in separate tables | Column-level privileges | RLS is row-level; splitting tables (contacts, coaching notes, guardians) is the simplest reliable way to restrict columns. |
| 0005 | Match events append-only with void markers | Mutable events | Required for offline multi-device sync and auditability. Queries must filter `voided_at is null`. |
| 0006 | Stats computed from events via SQL views (materialised if needed) | Store aggregates written by the app | Single source of truth; recomputable when a correction is made. Materialised views refreshed on match finalisation. |
| 0007 | Tactical frames stored as versioned JSON | Fully relational tokens/arrows | Board objects are a document; relational modelling adds complexity with no query benefit. |
| 0008 | next-intl with Greek default | Hand-rolled i18n; react-i18next | Best App Router integration, typed keys. |
| 0009 | Invite-only auth, MFA for admins | Open sign-up | Minors' data; closed user base. |
| 0010 | Enums as PostgreSQL enums for stable sets, lookup tables for club-configurable sets | All lookups / all enums | Positions, attendance, event types are stable → enums. Age groups, drill categories, competitions, venues differ per club → tables. |
| 0011 | EU hosting (Vercel fra1, Supabase Frankfurt) | US default regions | GDPR, latency from Greece. |
| 0012 | Competition rules and age eligibility are data (per competition), with no defaults for roster size | Hardcoded senior rules; per-age-group constants | Youth and senior competitions differ (roster, periods, overtime, caps, birth years). Validation reads the competition row. Cost: admins must fill in rules when creating a competition. |
| 0014 | Next.js Cache Components (`cacheComponents`) disabled; every authenticated page renders per request | Enable Cache Components with `use cache: private` | Pages show RLS-filtered data per user; per-request rendering removes the risk of caching one user's data for another. Cost: no static shell for app pages (acceptable for a small internal user base). Revisit for public/static pages. |
| 0015 | Locale from a cookie (`NEXT_LOCALE`), no locale prefix in URLs | `/el/...`, `/en/...` prefixes | Authenticated internal app, no SEO need; simpler routing with the Supabase session proxy. Greek is the default; the user's choice is also stored in `profiles.locale`. |
| 0016 | Tenant columns derived by triggers (`organization_id`, `team_season_id` copied from the parent row; sentinel default) | Clients send them | The client can't place a row in another tenant or team season by sending a wrong id; RLS checks run on the derived values. |
| 0013 | Data minimisation: pilot schema contains only essential athlete fields; restricted tables are added by later migrations after club approval | Create all tables now, leave empty | A table that does not exist cannot leak or be filled by mistake. Cost: later migrations when approved. |

## 12. Environments

| Env | Supabase | Next.js | Data |
|-----|----------|---------|------|
| Local | Supabase CLI (Docker) | `next dev` | `supabase/seed.sql` synthetic data |
| Preview | Supabase branch or shared staging project | Vercel preview per PR | Synthetic |
| Staging | Dedicated project | Vercel staging | Synthetic, production-like volume |
| Production | Dedicated project (Pro plan, PITR) | Vercel production | Real data **only after club approval** |

Secrets: `.env.local` (git-ignored), `.env.example` committed with placeholders; Vercel/GitHub encrypted env vars. `SUPABASE_SERVICE_ROLE_KEY` is never prefixed `NEXT_PUBLIC_`.
