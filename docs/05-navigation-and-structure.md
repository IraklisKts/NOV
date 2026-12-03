# 05 — Navigation & Folder Structure

## 1. Navigation (Greek default · English)

> **Implemented in Phase 1:** routes have no locale prefix (locale cookie, ADR 0015), so the `/[locale]` segment below reads as `/`. Pages live under `src/app/(app)/…`.

Sidebar on desktop, collapsible on tablet, bottom bar + "More" sheet on mobile. Items appear only if the user has access (and when the module's phase has shipped).

| # | Greek label | English label | Route | Visible to | Phase |
|---|-------------|---------------|-------|------------|-------|
| 1 | Πίνακας ελέγχου | Dashboard | `/[locale]/dashboard` | All staff | P1 |
| 2 | Ημερολόγιο | Calendar | `/[locale]/calendar` | All staff | P1 |
| 3 | Προπονήσεις | Training | `/[locale]/training` | Staff | P1 |
| 4 | Αγώνες | Matches | `/[locale]/matches` | Staff | P1 |
| 5 | Αθλήτριες / Αθλητές | Athletes | `/[locale]/athletes` | Staff | P1 |
| 5a | Αγωνιστικές διοργανώσεις | Competitions | `/[locale]/admin/competitions` (admin) | Club admin | P1 |
| 6 | Ομάδες | Teams | `/[locale]/teams` | Staff | P1 |
| 7 | Ασκήσεις | Drill library | `/[locale]/drills` | Staff | P2 |
| 8 | Τακτική | Tactics | `/[locale]/tactics` | Staff | P2 |
| 9 | Αντίπαλοι | Opponents | `/[locale]/opponents` | Staff | P2 (basic list P1) |
| 3a | Φόρτος προπόνησης · Αναφορά παρουσιών · Λειτουργία προπόνησης | Training load · Attendance report · Session mode | `/training/load`, `/training/attendance`, `/training/[id]/run` | Staff | P2 |
| 9a | Εργομετρικά | Ergometric tests | `/[locale]/ergometrics` (+ `/new`, `/[id]`, `/[id]/sheet`, `/tests`, `/export`) | Staff | P3 |
| — | Ημερολόγιο (iCal) | Calendar feed | `/calendar/<token>.ics` — public route, authorised by the token; link managed in Ρυθμίσεις | Staff | P3 |
| 10 | Στατιστικά | Analytics | `/[locale]/analytics` | Staff | P3 |
| 11 | Αναφορές | Reports | `/[locale]/reports` | Staff | P3 (attendance CSV P1) |
| 12 | Ανακοινώσεις | Announcements | `/[locale]/announcements` | All | P1 |
| 13 | Διαχείριση | Administration | `/[locale]/admin` | Club admin, super admin | P1 |

The Athletes label uses the gendered form per context: «Αθλήτριες» when the selected team is female (girls or women), «Αθλητές/τριες» department-wide — handled by ICU `select` in the message catalogue.

**Top bar:** team-season switcher (e.g. «Γυναίκες · 2026-27» — the main context selector; persists in a cookie), global search (athletes, matches, drills), quick-create (+ session, + match, + athlete), notifications (P4), language toggle ΕΛ/EN, user menu.

### Route map (Phase 1–3)

```
/[locale]
├── login, auth/callback, auth/set-password
├── dashboard
├── calendar                         week/month/list, sessions + matches
├── training
│   ├── sessions/[id]                details, attendance, notes, plan (P2)
│   ├── sessions/new
│   ├── series/[id]                  recurring definition
│   └── plans, plans/[id]            (P2) templates
├── matches
│   ├── [id]                         overview, result
│   ├── [id]/prepare                 (P1) roster, starting 7, subs, caps, opponent info, notes; versions in P2
│   ├── [id]/live                    (P3) tablet live tracking (full-screen layout)
│   └── [id]/review                  (P3) event log review & verification
├── athletes
│   ├── [id]                         tabs: profile · teams & history · attendance · stats (P3) · notes/contacts (deferred)
│   └── import                       CSV import wizard (admin)
├── teams
│   └── [teamId]/seasons/[seasonId]  roster, staff, schedule, stats
├── drills, drills/[id]              (P2)
├── tactics, tactics/[id]            (P2) board editor (full-screen layout)
├── opponents, opponents/[id]        (P2/P3) profile, reports, history
├── analytics                        (P3) players · team · goalkeepers · shot maps
├── reports                          (P3)
├── announcements
├── settings                         profile, language, password, MFA
└── admin                            organisation, seasons, age groups, venues, competitions, users & roles, audit log, imports
```

Layouts: `(app)` with sidebar for normal pages; `(focus)` full-screen layout for the live-match screen and the tactical board; `(auth)` for login.

## 2. Folder structure

Feature-based modular monolith. `app/` holds routing only; real code lives in `src/features/*`.

```
nov-polo/
├── .github/workflows/          ci.yml (typecheck, lint, unit, db tests, e2e)
├── docs/                       these documents + adr/
├── messages/
│   ├── el/                     common.json, athletes.json, training.json, …
│   └── en/
├── public/                     static assets (club logo only with permission)
├── supabase/
│   ├── config.toml
│   ├── migrations/             versioned SQL
│   ├── seed.sql                synthetic demo data (local/staging only)
│   ├── seed/                   generators for synthetic data (TS, faker with el locale)
│   └── tests/                  pgTAP: rls_*.test.sql, constraints_*.test.sql
├── src/
│   ├── app/
│   │   ├── [locale]/
│   │   │   ├── (auth)/login/…
│   │   │   ├── (app)/layout.tsx           sidebar shell
│   │   │   ├── (app)/dashboard/page.tsx
│   │   │   ├── (app)/athletes/…
│   │   │   ├── (focus)/matches/[id]/live/page.tsx
│   │   │   └── (focus)/tactics/[id]/page.tsx
│   │   ├── api/                           route handlers: exports, sync
│   │   └── layout.tsx
│   ├── features/
│   │   ├── auth/
│   │   ├── organization/                  orgs, seasons, age groups, venues
│   │   ├── teams/
│   │   ├── athletes/
│   │   │   ├── components/                AthleteTable, AthleteForm, AthleteCard…
│   │   │   ├── server/
│   │   │   │   ├── queries.ts             read functions (RSC)
│   │   │   │   ├── actions.ts             server actions ("use server")
│   │   │   │   └── import.ts              CSV parsing/validation
│   │   │   ├── domain/                    pure logic: age group eligibility, csv mapping
│   │   │   ├── schemas.ts                 Zod schemas (shared client/server)
│   │   │   ├── types.ts
│   │   │   └── __tests__/
│   │   ├── training/                      sessions, recurrence, attendance, planner
│   │   ├── drills/
│   │   ├── tactics/
│   │   │   ├── board/                     Konva stage, layers, tools, command stack
│   │   │   ├── presets/                   formation presets (JSON)
│   │   │   └── domain/                    frame schema, interpolation, pool geometry
│   │   ├── matches/                       schedule, preparation, lineup rules
│   │   ├── live-match/                    event pad, offline queue, sync
│   │   ├── analytics/                     stat formulas, charts, shot maps
│   │   ├── opponents/
│   │   ├── reports/
│   │   ├── announcements/
│   │   ├── dashboard/
│   │   └── admin/
│   ├── components/
│   │   ├── ui/                            shadcn/ui primitives (generated, themed)
│   │   ├── layout/                        AppShell, Sidebar, TopBar, PageHeader
│   │   ├── data/                          DataTable, EmptyState, ErrorState, Skeletons
│   │   └── charts/                        themed Recharts wrappers
│   ├── lib/
│   │   ├── supabase/                      server.ts, client.ts, admin.ts (server-only), middleware.ts
│   │   ├── auth/                          getCurrentUser, permissions, usePermissions
│   │   ├── i18n/                          next-intl config, routing, formatters
│   │   ├── errors.ts                      AppError, Result type
│   │   ├── dates.ts                       Athens tz helpers
│   │   └── utils.ts
│   ├── types/
│   │   └── database.types.ts              generated by `supabase gen types`
│   └── middleware.ts                      locale + session refresh
├── tests/e2e/                             Playwright specs
├── .env.example
├── eslint.config.mjs, prettier.config.mjs, tsconfig.json, vitest.config.ts, playwright.config.ts
└── package.json
```

**Boundary rules (enforced with ESLint `import/no-restricted-paths` or `eslint-plugin-boundaries`):**
- `features/x` may import from `components/`, `lib/`, `types/`, and another feature's **public** `index.ts` only (no deep imports).
- `components/` and `lib/` never import from `features/`.
- `server/` files start with `import "server-only"`.
- Only `features/*/server/admin-actions.ts` may import `lib/supabase/admin.ts`.
