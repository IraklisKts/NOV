# 01 — Product Requirements Document (PRD)

**Product:** NOV Water Polo Management & Performance Platform (working name: *NOV Polo*)
**Initial tenant:** Ναυτικός Όμιλος Βουλιαγμένης (NOV), Water Polo Department
**Pilot team:** Κορασίδες (Korasides), girls aged 15–17
**Initial users:** Head coach Isidora, her assistant coaches, and one club admin (to be designated by the club)
**Status:** v0.2, approved with adjustments (2 December 2026)
**Primary UI language:** Greek (`el`), with English (`en`) as a secondary language

---

## 1. Problem statement

Coaching staff currently manage rosters, training sessions, attendance, match preparation, tactics and statistics across spreadsheets, messaging apps, paper and whiteboards. That causes:

- No single source of truth for athletes across seasons and age categories.
- Attendance and match data that cannot be analysed over time.
- Tactical work (whiteboard photos, ad-hoc drawings) that is hard to reuse or share.
- Match statistics recorded inconsistently, so trends cannot be trusted.
- No controlled, privacy-aware way to handle data about minors.

## 2. Vision

One platform for the whole water polo department, from academy to senior teams, that connects administration, coaching, match work and performance analysis. Every athlete keeps one continuous record from her first academy season to the senior team.

## 2a. Pilot scope (initial release)

| Item | Decision |
|------|----------|
| Organisation | Ναυτικός Όμιλος Βουλιαγμένης (NOV) |
| Team | **Κορασίδες (Korasides)**, girls aged 15–17, one team season |
| Head coach | Isidora |
| Users | Head coach, her assistant coaches, one club admin designated by the club, and the developer as super admin |
| Data | **Synthetic only** until the club formally approves processing of real athlete data |
| Access | No public access, no self sign-up, no production deployment with real athlete data |

The pilot creates and seeds **only** the Korasides team. The schema, permissions and UI still support any number of teams, seasons and age groups, so other NOV teams are added later through the admin screens, without code changes.

**Age eligibility is never hardcoded.** "Ages 15–17" describes the pilot squad; it is not a rule in code. Age groups are a club-configurable list, and competition birth-year limits are stored per competition (see [03-database.md §5.7](03-database.md)). The app only shows a *warning* when an athlete is outside a competition's configured birth years.

Users without real accounts yet are represented by **documented placeholders and synthetic development accounts** (e.g. `head.coach@example.test`). Real names other than the head coach's first name, real emails and credentials are not invented or committed.

## 3. Goals and non-goals

### Goals (first 12 months)

| # | Goal | Measure of success |
|---|------|--------------------|
| G1 | The Korasides coaching staff run their weekly workflow in the platform (training, attendance, match preparation) | ≥ 90% of training sessions and matches recorded in the app over one season |
| G2 | Reliable attendance history | Attendance recorded for ≥ 95% of sessions; per-athlete attendance % available |
| G3 | Reusable tactical library | Coaches build and reuse plays instead of whiteboard photos |
| G4 | Trustworthy match statistics | Every finalised match has a verified event log; stats derive only from verified matches |
| G5 | Privacy by design for minors | Restricted data visible only to authorised roles, enforced by RLS and tested automatically |
| G6 | Ready for the whole department | Adding a new team (e.g. women's senior, men's U17) needs configuration only, no code or schema change |

### Non-goals (for now)

- Financial management (membership fees, payments, invoicing).
- Public website / fan-facing content.
- Federation (ΚΟΕ) result submission or integration.
- Native mobile apps (the web app will be responsive and later a PWA).
- Medical records, AMKA and home addresses. Only the athlete status (e.g. *injured*) is in scope. Medical certificate expiry tracking is deferred until the club confirms it is needed and who may see it.
- Wearables / GPS / biometric data.

## 4. Personas

| Persona | Description | Key needs | Primary device |
|---------|-------------|-----------|----------------|
| **Head coach (Korasides — Isidora)** | Plans the season, runs sessions, picks rosters, designs tactics | Fast session planning, attendance at a glance, tactics library, match prep | Laptop at office, tablet at the pool |
| **Assistant coach** | Runs parts of sessions, records attendance and match events | One-tap attendance, live match tracking | Phone/tablet at the pool |
| **Analyst** | Codes matches, produces stats and reports | Accurate event entry, filters, exports | Laptop, tablet at matches |
| **Club admin (department manager)** | Owns teams, seasons, staff and athlete records | Bulk import, team set-up, user invitations | Laptop |
| **Super admin (platform operator)** | Technical owner | Manage organisations, users, support | Laptop |
| **Athlete** *(later phase)* | Sees her schedule, feedback and stats | Mobile-first, simple | Phone |
| **Parent/guardian** *(later phase)* | Sees schedule and announcements for his/her child | Minimal, trustworthy | Phone |

## 5. Functional requirements by module

Priority key: **P1** = MVP (Phase 1), **P2** = Phase 2, **P3** = Phase 3, **P4** = Phase 4.

### A. Dashboard — P1 (extended in later phases)
- Cards: total athletes, active teams, upcoming sessions (7 days), upcoming matches, attendance last 30 days, recent results, announcements, quick actions.
- All counts are scoped to the teams the user can access (RLS does the filtering, not the UI).
- Recent activity feed comes from the audit log, filtered to accessible teams. *(P2)*
- Announcements: create, pin, target to team(s). *(P1 basic; audiences for athletes/parents in P4)*

### B. Athlete management — P1
- **Initial release collects only:** first name and surname, date of birth, playing position, cap number, athlete status (active, injured, inactive, left club), team and season assignment.
- **Profile photo:** supported technically but **switched off** (organisation setting) until the club approves photo processing and consent is recorded.
- **Not collected:** AMKA, home address, detailed medical records, nationality, gender (implied by the team), federation ID. Medical certificate expiry is deferred.
- **Designed but deferred** (created only once the club approves them and their access rules): contact details, guardian details, consents, per-athlete coaching notes. When added, they live in separate restricted tables; assistant coaches get limited contact access (phone + emergency contact only).
- Positions: Goalkeeper, Centre forward, Centre back, Driver, Wing, Utility. An athlete has one playing position (secondary positions may come later).
- Season history: list of team assignments per season, computed from assignments (never overwritten).
- Head coaches and club admins can **create** athlete records; only club admins (and super admins) can **archive** them.
- CSV import (with validation preview and error report) and CSV export of the fields above. *(Import P1 for admins; export P1)*
- Match stats and attendance tabs on the profile (attendance P1; stats P3).

### C. Team management — P1
- A **team** is a persistent identity (e.g. "Γυναίκες", "Νεάνιδες Κ17"). A **team season** is that team in a given season, with its own roster, staff, sessions and matches.
- Create/edit teams; manage seasons (open, active, archived); roll a team over to a new season (copy staff and, optionally, roster).
- Assign athletes (with date range, roster role e.g. *regular*, *guest from U17*) and staff (head coach, assistant, analyst).
- Roster view, team schedule (sessions + matches), team stats (P3).
- An athlete can be on several team seasons at the same time (e.g. U17 and Women's) and her history is kept.

### D. Training management — P1 (planner P2)
- Calendar views: week, month, list. Filter by team, venue, coach.
- Create/edit/cancel sessions. Cancelled sessions are kept (status), not deleted.
- Recurring sessions (weekly patterns with exceptions) generated as concrete session rows.
- Fields: team season, coaches, venue (pool), start/end, objectives, description, intensity (optional), notes.
- Attendance: Present, Absent, Excused, Late — one tap per athlete, "mark all present" shortcut, optional reason.
- Coaching notes per session (staff only).
- **Training planner (P2):** session blocks (warm-up, main, etc.) built from drills, saved as reusable templates.

### E. Drill library — P2
- Fields: name, category (multi), description, objective, difficulty (1–5), duration, min/max athletes, equipment, step-by-step instructions, images, video links, coaching notes, optional tactical diagram from the tactical board.
- Categories: Swimming, Conditioning, Shooting, Passing, Goalkeeping, Defence, Attack, Man-up, Man-down, Counterattack, Tactical. Stored as a lookup so the club can add more.
- Search (full text in Greek and English), filters, favourites. Drills are organisation-wide, shareable across teams.

### F. Tactical board — P2
- Pool drawn to scale (configurable: 25 × 20 m women, 30 × 20 m men; youth pools may be smaller) with goal lines, 2 m, 5 m, 6 m lines, half-way line and goals.
- Tokens: own players (cap numbers, colours), opponents, goalkeepers, ball. Drag-and-drop, snap to formation presets.
- Drawing: movement arrows, passing paths (dashed), ball path, zones/highlight areas, free text.
- Undo/redo, layers, lock objects.
- Presets: 6v6 (4-2, 3-3), 6v5 man-up (4-2 / 3-3 man-up), 5v6 man-down (box, umbrella), M-drop, press, zone, counterattack, penalty, timeout set-ups.
- **Frames:** a play is an ordered list of frames; animation interpolates token positions between frames.
- Save, duplicate, organise in folders, tag; attach to a training session or match plan.
- Export as PNG (P2) and PDF (P2, one frame per page).

### G. Match management — P1 (schedule + basic preparation) / P2 (advanced preparation)
- Match fields: our team season, opponent, competition, round, date/time, venue, home/away, status (scheduled, live, finished, postponed, cancelled), final score with per-period scores, notes.
- **Competition rules are configuration, not code.** Each competition stores its own roster limit, number of periods, period length, overtime rule, penalty shoot-out rule, timeouts and cap-number conventions (number range, goalkeeper caps). There is **no built-in default roster size**: the admin sets it when creating the competition, and preparation validates against it. Senior rules are never assumed for Korasides.
- **Basic match preparation (P1):**
  - Select the match roster from the team-season roster, validated against the competition's roster limit.
  - Select the starting seven: exactly one goalkeeper and six field players.
  - Selected players who are not starters are the substitutes.
  - Assign cap numbers (unique per match, within the competition's cap range; goalkeeper cap convention shown as a hint).
  - Record opponent information: opponent team and free-text notes about the opponent for this match.
  - Add pre-match notes.
  - Save the plan (draft), and mark it *final*.
- **Advanced preparation (P2):** multiple plan versions side by side, attaching tactical-board plays, structured opponent scouting reports (P3) reused across matches.

### H. Live match tracking — P3
- Tablet-first screen: big buttons, two taps per event (event type → player), period/clock control.
- Events: goal, shot (on target / missed / blocked), save, assist, steal, turnover, exclusion, exclusion earned, penalty earned/scored/missed, timeout, substitution. Plus context flags: situation (6v6, 6v5, 5v6, counter, penalty).
- Each event: match, period, clock, team (own/opponent), athlete (optional for opponent), type, location (optional pool coordinate), notes.
- Undo = void the event (keep it in the log with who voided it).
- Offline-first: local queue in IndexedDB, idempotent sync, conflict-free (append-only).
- Match finalisation: an authorised user reviews and marks the event log *verified*; only verified matches feed statistics.

### I. Performance analytics — P3
- Individual, team and goalkeeper dashboards with filters (athlete, team, season, match, competition, date range).
- Formulas are documented (see [03-database.md §8](03-database.md#8-statistics-definitions)) and every percentage shows numerator/denominator.

### J. Shot maps — P3
- Record shot location on pool diagram; outcome colour coding; heatmaps; filter by athlete/team/opponent/season.

### K. Opponent analysis — P3
- Opponent clubs and their teams, historical results vs. NOV, roster (names/caps only), strengths/weaknesses, tactical notes, video links, scouting reports (versioned, reusable into a new match plan).

### L. Reports — P3
- Athlete, team, match, attendance, season, opponent reports. CSV for tabular data; PDF for formatted reports. Attendance report CSV ships in P1.

### Phase 4 (P4)
Video analysis and tagging, PWA/offline everywhere, notifications (email/push), athlete & parent portals, AI-assisted analysis, advanced analytics.

## 6. Non-functional requirements

| Area | Requirement |
|------|-------------|
| Localisation | Greek default, English selectable per user. All UI strings in message catalogues. Dates/numbers formatted per locale; timezone Europe/Athens. Greek-aware search (accent-insensitive: «Παπαδοπούλου» = «παπαδοπουλου»). |
| Security | Supabase Auth, invite-only accounts, MFA for admins, RLS on every table, service-role key only on the server for admin jobs. |
| Privacy | GDPR (and Greek Law 4624/2019). Data minimisation (only the six essential athlete fields in the pilot); restricted tables for any later sensitive data; private storage with signed URLs; audit log; retention rules; guardian consent tracking before real minors' data is entered. |
| Performance | Dashboard < 2 s on 4G; event entry acknowledged locally in < 100 ms. |
| Availability | Supabase managed hosting (EU region); daily backups (PITR on Pro plan). |
| Accessibility | WCAG 2.1 AA for core flows; touch targets ≥ 44 px (≥ 64 px on live-match screen). |
| Devices | Desktop (Chrome/Edge/Safari/Firefox, last 2 versions), iPad/Android tablets, phones ≥ 360 px wide. |
| Maintainability | Strict TypeScript, generated DB types, migrations in git, automated tests including RLS tests. |
| Observability | Error tracking (e.g. Sentry, EU data region), structured server logs. |

## 7. Assumptions

1. One organisation (NOV) and one pilot team (Korasides) at launch; the schema is multi-organisation and multi-team from day one.
2. Coaches and one club admin are the only users in the first release; athlete and parent accounts are out of scope until Phase 4.
3. Coaches keep read-only access to team seasons they coached in the past.
4. Production accounts (GitHub, Supabase, Vercel, domain) will belong to NOV, with the developer given appropriate access.
5. Statistics are internal coaching statistics, not official federation statistics.
6. Synthetic data only until the club approves data processing (DPIA / data processing agreement).
7. Video files are referenced by link (YouTube unlisted, Vimeo, Hudl, etc.) until Phase 4 decides on hosting.
8. Season runs roughly September–June; seasons are configured by admins, not hardcoded.

## 8. Decisions and open questions

Confirmed decisions and the remaining open questions are tracked in [00-README.md](00-README.md#decisions-log).
