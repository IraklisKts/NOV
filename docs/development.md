# Development guide

## Prerequisites

- Node.js ≥ 20.9 (developed on 20.19), npm 10
- Docker Desktop (runs the local Supabase stack)
- Git

> **OneDrive note.** The project currently lives in a OneDrive folder. `node_modules` and `.next` contain tens of thousands of files and make OneDrive sync (and installs/builds) very slow. Recommended: move the repository to a non-synced folder (e.g. `C:\dev\nov-polo`) and rely on Git for backup.

## First run

```powershell
npm install
npx supabase start          # first run pulls Docker images (several GB)
Copy-Item .env.example .env.local
npx supabase status -o env  # copy ANON_KEY and SERVICE_ROLE_KEY into .env.local
npm run dev                 # http://nov-waterpolo.localhost:3000 (or http://localhost:3000)
```

`npx supabase start` applies all migrations in `supabase/migrations` and loads `supabase/seed.sql`.

## Local address

The app is reachable at **http://nov-waterpolo.localhost:3000**. Browsers resolve every `*.localhost` name to this computer, and the Next.js dev server accepts `localhost` subdomains, so no hosts-file change is needed. Auth redirects (sign-in links, invitations) use this address (`NEXT_PUBLIC_SITE_URL`, `supabase/config.jsonc` → `site_url`). A real domain (e.g. a club subdomain) is configured only when a hosted environment exists.

## Synthetic development accounts (local only)

All seed data is **fictional**. The `.test` domain is reserved and never receives email. Local emails (invitations, sign-in links) arrive in Mailpit at http://127.0.0.1:54324.

| Account | Role | Notes |
|---------|------|-------|
| `super.admin@example.test` | SUPER_ADMIN (platform) | developer |
| `club.admin@example.test` | CLUB_ADMIN, NOV | placeholder until the club designates its admin |
| `head.coach@example.test` | HEAD_COACH, Κορασίδες 2026-27 | placeholder for Isidora |
| `assistant.coach@example.test` | ASSISTANT_COACH, Κορασίδες 2026-27 | placeholder |

Shared local password: `NovPolo-dev-2026` (defined in `supabase/seed.sql`; local stack only, never used anywhere else).

### Personal local accounts (git-ignored)

Personal logins for your own machine go in `supabase/seed.local.sql` (loaded after `seed.sql` on every `db reset`) and are listed in `LOGINS.local.txt`. Both match `.gitignore` patterns and must never be committed. If the file is missing, `db reset` simply prints `no files matched pattern`.

### Local real-data mode (one machine only)

The app is used by the head coach on one computer, not deployed. On that machine only, `supabase/seed.local2.athletes.sql` (git-ignored, generated from the club's test sheets outside the repo) runs last on `db reset` and:

1. removes every synthetic record of `seed.sql` (athletes, sessions, matches, opponents, testing days, targets, announcements) and the synthetic coaches' team roles; club structure, drills, tactics and the test catalogue stay;
2. adds the real Κορασίδες roster to the existing Κορασίδες team and a Μίνι Παίδων (12–14) team, with first name + initial of the surname, birth date or year, position, and the October CSS / RSA times. No body measurements.

`supabase/seed.local3.periodization.sql` (git-ignored, idempotent) then adds the head coach's periodisation setup: missing athletes and goalkeepers, the Νεάνιδες planning track (age group `NEANIDES`, U16 profile; Κορασίδες set to U14), training groups, the 2026-27 targets, and extends the season to 31 July. Press «Δημιουργία πλάνου» under Προπονήσεις → Περιοδισμός to build the weeks.

Set `NOV_LOCAL_REAL_DATA=true` in `.env.local` so the top banner says so. On that machine the head coach's personal account (in `seed.local.sql`) is also **club admin** (all teams, athlete archive, CSV import, admin pages); the MFA switch is off locally. In this mode:

- **`npm run db:reset` wipes everything entered in the app.** Take a backup first: `npm run db:backup` (auth + app data to `backups/`, git-ignored). Restore with `npm run db:restore -- backups/<file>.sql` (resets to an empty, migrated database, then loads the file).
- Apply new migrations without losing data with `npm run db:migrate`.
- The e2e suite needs the synthetic seed; run it only on a machine without the local file. pgTAP and unit tests are unaffected.
- Nothing from `seed.local*.sql`, `backups/` or `LOGINS.local.txt` is ever committed or pushed.

## Repository & CI

- GitHub: `IraklisKts/NOV`, branch `main`. Commit author for this repo: Iraklis-Kotsi.
- `.github/workflows/ci.yml` runs on every push/PR: typecheck, lint, Prettier, unit tests, production build, and a second job that starts Supabase, runs all pgTAP tests and checks that `src/types/database.types.ts` matches the schema. A third job runs the Playwright tests against a fresh synthetic database.

## Everyday commands

| Command | What it does |
|---------|--------------|
| `npm run dev` | Next.js dev server |
| `npm run typecheck` | `tsc --noEmit` (strict) |
| `npm run lint` | ESLint (includes the service-role import restriction) |
| `npm test` | Vitest unit tests (domain logic, dates, CSV, i18n key parity) |
| `npm run test:e2e` | Playwright end-to-end tests (run `npm run db:reset` first; uses the dev server on :3000 and synthetic accounts) |
| `npm run test:db` | pgTAP tests in `supabase/tests` (RLS & business rules) against the local DB |
| `npm run check` | all of the above |
| `npm run db:reset` | drop local DB, re-apply migrations, re-seed (**wipes entered data** — back up first) |
| `npm run db:migrate` | apply pending migrations, keep the data |
| `npm run db:backup` | data-only dump of the `auth` and `public` schemas to `backups/` (git-ignored) |
| `npm run db:restore -- <file>` | reset to an empty migrated DB and load a backup |
| `npm run db:types` | regenerate `src/types/database.types.ts` after a migration |
| `npx supabase migration new <name>` | create a new migration file |

## Dates in the seed and the e2e tests

The CI seeds a new database on every run, so the seed and the specs have to work on any day:

- **Matches** in `seed.sql` are placed around the day of seeding, every second Saturday: five played, three to come. «Αγωνιστική 6» is always 7–13 days ahead and has the draft plan that the match specs use.
- **Training sessions** run from 7 September 2026 to 18 June 2027, or to ten weeks after the day of seeding if that is later. Sessions that have ended are marked completed. The specs therefore keep working after the season, but the season itself stays 2026-27 (it ends on 30 June 2027): move it forward in the seed when the club changes season.
- **In a spec**, never write a fixed date for something that must be upcoming. Use `mondayIn(weeks)` from `tests/e2e/support/dates.ts`, which also lists which spec uses which week. Fixed dates are fine only for the past (e.g. the completed sessions of November 2026).

## Admin two-factor authentication

**Currently OFF** (`platform_settings.require_admin_mfa = false`). To turn it on (recommended before any real data):

```sql
update public.platform_settings set value = 'true' where key = 'require_admin_mfa';
```

When on, club/platform admins must enrol an authenticator app (TOTP) at first sign-in and enter a code at each sign-in; admin rights exist only in that verified (`aal2`) session. A `db reset` removes enrolments. The e2e setup deletes the synthetic admin's factors before each run so the enrolment flow is always tested.

## AI assistant (Phase A)

**Currently OFF** (`platform_settings.ai_assistant_enabled = false`, the kill switch). Phase A works without any athlete data: scientific literature (Europe PMC + Crossref verification), the knowledge library (`/assistant/library`), the periodisation plan and the drill library. Design: [docs/ai](ai/AI_ARCHITECTURE.md).

1. Credentials (server only): either run `ant auth login` once on the machine, or put `ANTHROPIC_API_KEY=…` in `.env.local` (never commit it). Optional: `CROSSREF_MAILTO`, `AI_MONTHLY_TOKEN_BUDGET`.
2. Turn it on:

```sql
update public.platform_settings set value = 'true' where key = 'ai_assistant_enabled';
```

3. Restart `npm run dev`. The menu shows **Βοηθός**.

What leaves the machine: the questions (athlete names typed by the user are replaced by a placeholder first), team-level plan and drill information, and search terms sent to Europe PMC / Crossref. No athlete records. Each tool call is logged in `ai_tool_calls`. Turn the switch off to stop everything at once.

## Node version

Node 20 works for the app, but `@supabase/supabase-js` warns that Node ≤ 20 is deprecated and its realtime client needs Node 22's built-in WebSocket outside Next.js. CI uses Node 22; upgrading locally to Node 22 LTS is recommended.

## Working rules

- **Every schema change is a migration** in `supabase/migrations`, followed by `npm run db:types`. Never edit a migration after it has been merged.
- **Every new table**: RLS enabled, policies per command, pgTAP tests for at least head coach / assistant / other team / other organisation / anonymous.
- **No hardcoded user-facing text**: add keys to both `messages/el.json` and `messages/en.json` (a unit test checks they match).
- **No real athlete data** anywhere until the club's written approval (see docs/00-README.md, Q1).
- **No new athlete fields** without a club decision (data minimisation, docs/01-prd.md §5.B).
- Competition rules and age eligibility are **data** (competitions table); never hardcode roster sizes, periods, caps or birth years.
- The service-role key is only for `src/features/admin/server/actions.ts` (ESLint enforces it).

## Project layout

```
src/app/(auth)/…            login, auth/confirm (email links), auth/set-password
src/app/(app)/…             authenticated pages (dashboard, training, matches, athletes, admin, settings)
src/features/<feature>/     components/, server/ (queries.ts, actions.ts), domain/ (pure logic + tests), schemas.ts
src/components/ui/          shadcn-style primitives (owned in repo)
src/lib/                    supabase clients, auth context, dates, csv, utils
src/i18n/                   next-intl config (cookie-based locale, Greek default)
messages/el.json, en.json   all UI text
supabase/migrations/        versioned SQL (schema, RLS, triggers, RPCs)
supabase/seed.sql           synthetic data (local/staging only)
supabase/tests/             pgTAP tests
supabase/templates/         auth email templates (Greek, token_hash links)
```
