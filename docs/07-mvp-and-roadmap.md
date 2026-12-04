# 07 — MVP Scope & Development Roadmap

## 1. MVP (Phase 1) — "The Korasides coaching staff's weekly workflow"

**Pilot:** NOV, team Κορασίδες (girls 15–17), head coach Isidora, her assistant coaches, one club admin. **Synthetic data only**; no public access; no deployment with real athlete data.

**Goal:** the Korasides coaching staff can manage their roster, plan and record every training session with attendance, keep the match calendar with results, and prepare each match (roster, starting seven, substitutes, caps, opponent info, notes), all in Greek, on laptop, tablet and phone, with production-grade security.

### In scope

| Area | Included |
|------|----------|
| Foundation | Next.js + TS strict, Tailwind + shadcn/ui themed, next-intl (el default / en), Supabase local + staging, CI, tests, error tracking |
| Auth | Invite-only accounts, email+password and magic link, password reset, MFA for admins, language preference |
| RBAC/RLS | All roles modelled in the DB; **active UIs for SUPER_ADMIN, CLUB_ADMIN, HEAD_COACH, ASSISTANT_COACH, ANALYST**. RLS + pgTAP tests on every table |
| Club structure | Organisation settings, seasons, age groups, venues, teams, team seasons, staff assignment. Only Korasides is created in the pilot; the admin screens can add more teams later |
| Athletes | Six essential fields only (name, surname, date of birth, position, cap number, status) + team/season assignment & history; head coaches create, admins archive; CSV import (admin) and export; accent-insensitive search. Photos, contacts, guardians, consents and per-athlete notes are deferred |
| Training | Calendar (week/month/list), create/edit/cancel sessions, weekly recurring series with exceptions, venues, coaches, objectives, description, session notes, attendance (4 statuses, mark-all, late minutes), session history |
| Matches | Competitions with fully configurable rules (roster limits, periods, period length, overtime, penalties, cap conventions, birth-year window), opponents (basic list), match scheduling, home/away, status, final + per-period score entry, notes, match list & detail |
| **Match preparation (basic)** | Match roster selection validated against the competition, starting seven (1 GK + configured field players), substitutes, cap numbers, opponent information, pre-match notes, save as draft / mark final |
| Dashboard | Stat cards, upcoming sessions & matches, attendance overview (30 days), recent results, announcements, quick actions — all permission-scoped |
| Announcements | Staff announcements, pin, target team seasons |
| Reports | Attendance CSV export per team season / date range |
| Audit | Audit log triggers on key tables; admin audit view |
| Demo data | Synthetic seed: NOV, one season, **one team (Korasides)**, ~18 fake athletes, synthetic staff accounts (`*@example.test`), a recurring training series with attendance history, a synthetic competition and fixtures, one prepared match |

### Explicitly out of MVP (and where it goes)

Drill library, training planner/templates, tactical board & animations, play library, multi-version match plans with attached tactics (Phase 2) · live event tracking, statistics, shot maps, opponent reports, PDF reports (Phase 3) · athlete/parent portals, notifications, video, PWA/offline everywhere, AI (Phase 4).

### MVP acceptance criteria (examples)

- The Korasides head coach sees **only** her team seasons' sessions, athletes and matches; a pgTAP test proves a coach of another (test-only) team cannot read Korasides data, and a user of another organisation sees nothing.
- Moving an athlete from Korasides 2025-26 to another team in 2026-27 keeps her Korasides attendance visible in her history.
- A match plan cannot be finalised unless it has exactly 1 goalkeeper + the competition's field players as starters, a roster within the competition's limits and unique caps in the competition's range — changing the competition's rules changes the validation without code changes.
- Creating a weekly series Mon/Wed/Fri 18:00–20:00 Sep–Jun generates correct sessions across the October DST change (Athens time stays 18:00).
- Attendance for a 16-athlete session can be recorded on a phone in under 60 seconds.
- Importing a 50-row CSV with 3 invalid rows shows a preview, imports 47 and produces a downloadable error report.
- Every page works in Greek and English with no hardcoded strings (CI key-parity check passes).
- Lighthouse accessibility ≥ 90 on dashboard, athletes, session attendance.

## 1a. Implementation status (3 December 2026)

| Milestone | Status |
|-----------|--------|
| M1.1 Foundation | ✅ Next.js 16 + TS strict, Tailwind 4, shadcn-style UI kit, next-intl (el/en), app shell, ESLint/Prettier, Vitest, local Supabase |
| M1.2 Auth & RBAC | ✅ Invite-only accounts, password + magic link, set password, RLS helpers & policies on every table, 46 pgTAP tests. ✅ GitHub Actions CI (typecheck, lint, format, unit, build, pgTAP, types drift). ✅ MFA (TOTP) required for club and platform admins, enforced in the database (admin rights only at aal2) |
| M1.3 Club structure | ✅ Seasons, age groups (descriptive), venues, teams, team seasons, staff assignment, admin UI, team-season switcher. ✅ season rollover (copy staff/roster, history kept) |
| M1.4 Athletes | ✅ Six-field profile, create (head coach via RPC) / edit / archive (admin only), roster assignment & history, search, CSV export. ✅ CSV import (admins, preview, Greek headers, no duplicates, all-or-nothing) |
| M1.5 Training & attendance | ✅ Week calendar, single & recurring sessions (DST-safe), edit/cancel, attendance (4 statuses, mark-all, late minutes), staff notes, attendance CSV |
| M1.6 Matches & preparation | ✅ Competitions with fully configurable rules, opponents, fixtures, results, basic match preparation (roster, starting seven, subs, caps, opponent info, notes, draft/final) validated in the database |
| M1.7 Dashboard | ✅ Stat cards, upcoming sessions/matches, recent results, attendance 30 days, staff, quick actions. ✅ staff announcements (club-wide by admins, team-targeted by head coaches) |
| M1.8 Hardening | ✅ CI, ✅ Playwright e2e (10 tests: auth, admin MFA, attendance on mobile, match preparation, athletes, language). ⏳ accessibility pass, Greek copy review with coaches, staging environment |

## 2. Roadmap & milestones

Estimates assume one full-time developer working with AI assistance plus regular coach feedback; they are planning ranges, to be refined after Phase 1 milestone M1.2.

### Phase 0 — Discovery & architecture *(this document set)*
- Exit: documents approved, blocking open questions answered, club data-processing approach agreed (or synthetic-only confirmed).

### Phase 1 — Foundation & MVP *(≈ 11–13 weeks)*

| Milestone | Content | Exit criteria | Est. |
|-----------|---------|---------------|------|
| **M1.1 Foundation** | Repo, Next.js, TS strict, ESLint/Prettier/Husky, Tailwind v4 + shadcn theme tokens, next-intl el/en, app shell (sidebar/top bar/mobile nav), Supabase CLI, CI pipeline, Sentry | App shell renders in el/en; CI green; preview deploys | 1–1.5 w |
| **M1.2 Auth & RBAC** | profiles, platform_admins, org members, team_staff; RLS helpers; pgTAP harness with role fixtures; invite flow; login/magic link/reset; MFA for admins; permissions hook | Invited user can log in; RLS tests for identity tables pass | 1.5 w |
| **M1.3 Club structure** | organisations, departments, seasons, age groups, venues, teams, team seasons, staff assignment UI, team-season switcher, rollover RPC | Admin can set up NOV with 4 teams for 2026-27 | 1.5 w |
| **M1.4 Athletes** | athletes + restricted tables, photo storage, assignments/history, list/detail/forms, search, CSV import/export, audit triggers | Acceptance criteria for athletes met | 2 w |
| **M1.5 Training & attendance** | sessions, series + recurrence RPC, calendar views, session detail, attendance UI, notes, attendance CSV | Acceptance criteria for training met | 2–2.5 w |
| **M1.6 Matches & preparation** | competitions (configurable rules), opponents, matches CRUD, scores, calendar integration, basic match preparation | Fixtures manageable; a match can be prepared and finalised | 2 w |
| **M1.7 Dashboard & announcements** | dashboard queries/cards/charts, announcements, audit view | Dashboard scoped correctly for each role | 1 w |
| **M1.8 Hardening & pilot** | Playwright e2e for core flows, accessibility pass, Greek copy review with coaches, performance check, staging UAT with synthetic data | Coaches sign off pilot on staging | 1 w |

### Phase 2 — Coaching *(≈ 9–11 weeks)*

**Status (4 December 2026):** ✅ M2.1 drill library · ✅ M2.2 training planner (templates copied into sessions) · ✅ M2.3 tactical board core (Konva pool to scale with 2/5/6 m lines, own/opponent caps with auto numbering and red goalkeeper caps, ball, move/pass/shot arrows, text, zones, undo/redo, keyboard shortcuts, frames, folders, duplicate, PNG export, situation presets) · ✅ M2.4 animation: timeline playback (scrub, speed, loop, step), "move along arrows" frame generation, free practice for all coaches, full screen, animated previews (PDF export still pending; PNG available) · ✅ M2.5 advanced match preparation: plan versions (copy, name, one final version per match), plays attached to match plans and training sessions, printable match sheet · ⏳ M2.0 tablet test on the club's real devices.

| Milestone | Content |
|-----------|---------|
| M2.0 Board spike (can run at end of Phase 1) | Konva pool rendering, touch drag on iPad, frame interpolation prototype — de-risk before committing |
| M2.1 Drill library | drills, categories, media, search, favourites |
| M2.2 Training planner | plans/templates, blocks, apply to sessions |
| M2.3 Tactical board core | pool geometry, tokens, drawing tools, undo/redo, save, folders, duplicate |
| M2.4 Presets & animations | situation presets, frames timeline, playback, PNG/PDF export |
| M2.5 Advanced match preparation | multiple plan versions side by side, attach tactical plays, printable match sheet |

### Phase 3 — Performance *(≈ 10–12 weeks)*

**Status (6 December 2026):** ✅ M3.1 event model & tablet live pad (two-tap recording, match clock, situation from NOV's point of view, goalkeeper changes, optional shot location) · ✅ M3.2 offline queue on the device (localStorage; events and undos sent in order; duplicate-safe) · ✅ M3.3 review & verification (void with reason; verify derives the score; reopen) · ✅ M3.4 player / team / goalkeeper analytics with documented formulas (verified matches only; competition and date filters) · ✅ M3.5 shot map (NOV shots, per athlete) · ⏳ M3.6 opponent analysis · ⏳ M3.7 reports (PDF/CSV) · ⏳ charts with Recharts (simple CSS bars for now) · ⏳ service worker so the live page itself loads offline (today the queue survives offline, but the page must be open).

**Ergometric tests (added 7 December 2026, Εργομετρικά):** ✅ per-club test catalogue (12 performance-only defaults, unit, lower/higher is better, protocol; head coaches add/archive) · ✅ testing days per team season with their battery of tests · ✅ poolside entry grid (athletes × tests, Enter moves to the next athlete, `33.45` / `1:05.30` time parsing, autosave per cell, previous value, delta, personal best, rank) · ✅ progress view (team average, team best, one athlete; better is always up) and per-athlete table · ✅ athlete-profile card · ✅ CSV export · ✅ RLS + 11 pgTAP tests, unit tests, e2e test.

**Training, round 2 (8 December 2026):** ✅ focus areas per session (swimming, technique, tactics, shooting, conditioning, game play, goalkeepers, recovery) · ✅ weekly summary on the calendar (sessions, minutes, average intensity, load, minutes per focus) · ✅ copy a week (sessions + plans, DST-safe) 1–4 weeks ahead · ✅ coach's session rating (1–5, team level) · ✅ training-load page (minutes × intensity per week, minutes by focus, week-on-week change with a > 30 % spike flag, 4-week average) · ✅ attendance report (per-athlete rate, counts, streak, follow-up flag after 3 absences in a row, heatmap of the last 30 sessions) · ✅ poolside session mode (block-by-block countdown, beeps, +1 minute, next-block preview, drill instructions, full screen, screen kept awake) · ✅ training sub-navigation · ✅ 8 pgTAP tests, unit tests, e2e test.

**CSS & RSA (11 December 2026):** ✅ 300 m and 5 × 20 m RSA tests in the catalogue · ✅ testing-day analysis card: CSS, paces per 100 / 80 / 40 m, aerobic group, RSA best / mean / fatigue index / decrement, speed group, team means, pace table at 90–110 % of CSS · ✅ synthetic CSS & RSA day in the seed · ✅ unit tests (formulas checked against the club's sheet).

**Coach insights (10 December 2026):** ✅ ergometric targets and minimums per test and age group (catalogue editor; results coloured in the entry grid, overview and athlete card; "at target" counts; target line on the chart) · ✅ printable recording sheet for a testing day (athletes × tests, previous value in small type, two blank rows) · ✅ compare two athletes on the progress chart · ✅ dashboard "needs attention" card (absence runs, load spike, testing days without results, unfinalised match plans, unplanned sessions) · ✅ private iCal feed for Google / Apple / Outlook (create, regenerate, revoke in Settings) · ✅ 17 pgTAP tests, unit tests, e2e tests.

**Tactics board, round 3 (7 December 2026):** ✅ movement trails (previous frame faded, a path per player) · ✅ keyboard shortcuts (1–9 tools, Esc) · ✅ mirror top/bottom and swap ends for the whole play · ✅ apply a formation preset to the current frame · ✅ ball snaps into the nearest player's hand · ✅ printable frames sheet.

| Milestone | Content |
|-----------|---------|
| M3.1 Event model & live pad | match_events, live UI, clock/period control, undo (void) |
| M3.2 Offline queue & sync | IndexedDB queue, idempotent sync, multi-device, service worker for live route |
| M3.3 Review & verification | event log editor (void + re-enter), finalisation, stats refresh |
| M3.4 Player / team / GK analytics | formulas as tested SQL + TS, dashboards, filters, comparison tables, trends |
| M3.5 Shot maps | location capture, maps, heatmaps, filters |
| M3.6 Opponent analysis | opponent profiles, players, versioned reports, reuse into match plans |
| M3.7 Reports | athlete, team, match, season, opponent — PDF + CSV |

### Phase 4 — Advanced *(scoped separately)*
Athlete & parent portals (with consent model live), notifications (email + web push), PWA install & broader offline, video analysis (hosting decision, tagging linked to events), AI-assisted analysis (e.g. natural-language stat queries, opponent tendency summaries — with strict data-protection review), advanced analytics (lineup plus/minus, time-in-water).

## 3. Definition of done (every feature)

- Migrations + RLS policies + pgTAP tests for new tables.
- Zod validation on client and server; DB constraints for invariants.
- Loading, empty, error states.
- el + en strings, no hardcoded text.
- Unit tests for domain logic; e2e for the main happy path.
- Responsive check at 375 / 768 / 1280 px.
- Audit logging where the table is in the audited list.
- Docs/ADR updated if a decision changed.
