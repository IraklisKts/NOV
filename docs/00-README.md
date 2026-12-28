# NOV Water Polo Platform: design documents

**Status:** v0.2. Product direction approved with adjustments on 2 December 2026. Phase 1 in progress with synthetic data only.
**Organisation:** Ναυτικός Όμιλος Βουλιαγμένης (NOV), Water Polo Department
**Pilot team:** Κορασίδες (Korasides), girls aged 15–17, head coach Isidora
**Primary UI language:** Ελληνικά (default) · English (option)

## Documents

| # | Document | Contents |
|---|----------|----------|
| 1 | [01-prd.md](01-prd.md) | Product requirements: pilot scope, goals, personas, requirements per module with phase tags, non-functional requirements, assumptions |
| 2 | [02-architecture.md](02-architecture.md) | System architecture, tech choices, layering, auth, storage, offline strategy, i18n, ADR list, environments |
| 3 | [03-database.md](03-database.md) | ERDs, enums, table definitions (pilot vs deferred), competition rules, views, indexes, statistics formulas, privacy & retention |
| 4 | [04-roles-permissions.md](04-roles-permissions.md) | Role model, permissions matrix, RLS pattern and examples, service-role rules |
| 5 | [05-navigation-and-structure.md](05-navigation-and-structure.md) | Navigation (Greek/English labels), route map, folder structure, module boundaries |
| 6 | [06-design-system.md](06-design-system.md) | Design principles, colour/typography tokens, components, key screen concepts, accessibility, localisation |
| 7 | [07-mvp-and-roadmap.md](07-mvp-and-roadmap.md) | Pilot MVP scope, acceptance criteria, milestones for Phases 1–4, definition of done |
| 8 | [08-risks.md](08-risks.md) | Technical and product risks, mitigations, recommendations |
| — | [development.md](development.md) | How to run the project locally, synthetic accounts, scripts |
| — | [deployment.md](deployment.md) | Cloud deployment on free plans (Supabase EU + Vercel), data transfer, phones, backups |
| AI | [ai/](ai/AI_PRODUCT_REQUIREMENTS.md) | **Draft for review (2026-12-18):** NOV AI Sports Science Assistant: product requirements, architecture, data requirements, knowledge base, tools & permissions, PhD research workspace, evaluation & safety, roadmap. Not implemented |

## Pilot scope

- **One organisation** (NOV) and **one team**: Κορασίδες, girls aged 15–17, in one season.
- **Users:** head coach Isidora, her assistant coaches, one club admin (to be designated by the club), and the developer as super admin.
- **Synthetic data only.** Real athlete data is entered only after the club formally approves the processing. No public access and no production deployment with real data.
- **Built for the whole department.** Other teams, age groups and seasons are added later through the admin screens, with no code or schema changes. They are not created or seeded in the pilot.
- **Age eligibility and competition rules are configuration.** Nothing about age categories, roster sizes, periods, overtime, penalties or cap numbers is hardcoded.

## Key decisions at a glance

1. **Modular monolith:** one Next.js App Router app with code organised by feature, and one Supabase project in the EU.
2. **The database enforces security.** Every table has Row Level Security (RLS), and every app query runs with the user's own session. The service-role key is used only for a few audited admin actions on the server.
3. **`teams` + `team_seasons`.** Korasides is a team that lasts across seasons. Each season it has its own roster, staff, sessions and matches, and access rights are given per team season. Athletes have one record for life, and roster assignments keep their history.
4. **Data minimisation.** The pilot stores only name, surname, date of birth, playing position, cap number, status and team/season assignment. Photos are off until approved. Contacts, guardians, consents and coaching notes are designed but **not created** until the club approves them.
5. **Roles are scoped:** platform → organisation → team season. One person can hold different roles on different teams.
6. **Match events are append-only** (Phase 3). "Undo" marks an event as void instead of deleting it. A goal is stored once, as a shot with outcome *goal*.
7. **Statistics come only from verified matches** (Phase 3), using documented formulas. Every percentage shows its numerator and denominator.
8. **Tactical plays are stored as versioned JSON frames** (Phase 2), with coordinates in metres on the pool.
9. **Greek is the default language** (next-intl). The database stores stable English codes and the UI translates them. Search ignores Greek accents.
10. **Invite-only accounts**, with MFA for admins. Athlete and parent accounts are out of scope until Phase 4.

## Decisions log

| Date | Decision | Source |
|------|----------|--------|
| 2026-12-02 | Pilot = Korasides (girls 15–17), head coach Isidora, her assistants, one club admin designated by the club | Product owner |
| 2026-12-02 | Basic match preparation (roster, starting seven, substitutes, caps, opponent info, pre-match notes, save) moves into Phase 1. Tactical board, animations and play library stay in Phase 2 | Product owner |
| 2026-12-02 | Pilot athlete data limited to: name, surname, date of birth, playing position, cap number, status, team/season assignment. No AMKA, no home address, no medical records. Medical certificate expiry deferred. Photos only after approval | Product owner |
| 2026-12-02 | No default roster size. Roster limit, periods, period length, overtime, penalties and cap conventions are set per competition (fixes the earlier 14 vs 15 inconsistency) | Product owner |
| 2026-12-02 | Greek default UI, English alternative | Product owner (Q21 docs stay English) |
| 2026-12-02 | Athlete and parent accounts out of scope until Phase 4 (Q7) | Product owner |
| 2026-12-02 | Head coaches can create athlete records; only authorised admins archive them (Q8) | Product owner |
| 2026-12-02 | Coaches keep read-only access to previous team seasons (Q9) | Product owner |
| 2026-12-02 | Assistant coaches get limited contact information: phone and emergency contact only, once contact data is approved (Q10) | Product owner |
| 2026-12-02 | Production accounts will belong to NOV; the developer gets appropriate access (Q5) | Product owner |
| 2026-12-05 | Admin MFA switched OFF for the synthetic-data pilot; kept as a platform switch (`platform_settings.require_admin_mfa`) to turn on before real data | Product owner |
| 2026-12-03 | Repository hosted on GitHub (`IraklisKts/NOV`), commits authored as Iraklis-Kotsi | Product owner |
| 2026-12-11 | CSS (critical swim speed) and RSA (5 × 20 m, 5″ stop) added to the ergometric catalogue, following the club's own test sheets: CSS and training paces, RSA best / mean / fatigue index / decrement and training groups are derived in the app from the raw times. Body measurements in the same sheets (weight, height, skinfolds, body fat, biological age) are **not** added — Q23 | Product owner |
| 2026-12-04 | Greek wording follows the active team: \`messages/el.json\` speaks of a women's team (αθλήτριες), \`messages/el.male.json\` overrides the gendered strings (αθλητές, positions, statuses, roster roles) for men's and mixed teams, merged in \`src/i18n/request.ts\`. New athletes are created into a chosen team (any team the user manages) and can be assigned to further teams from their profile | Product owner |
| 2026-12-04 | The app will not go live for now: it is used by the Κορασίδες head coach on one computer. That machine runs in **local real-data mode** — all synthetic data removed, real Κορασίδες and Μίνι Παίδων (12–14) rosters shown as first name + surname initial — from the git-ignored seed file; the committed `seed.sql`, tests and CI stay synthetic. `db:backup` / `db:restore` / `db:migrate` scripts protect the data entered there; `NOV_LOCAL_REAL_DATA` switches the banner | Product owner (club approval pending) |
| 2026-12-04 | At the product owner's request, the real Μίνι Παίδων and Κορασίδες–Νεανίδες rosters (name, date of birth or birth year, position) and their CSS / RSA times are loaded **on the developer's machine only**, from a git-ignored file (`supabase/seed.local2.athletes.sql`). Nothing real is committed, pushed or deployed; the club's formal approval of real-data processing is still pending, and that file must be deleted if it is not given | Product owner (club approval pending) |
| 2026-12-07 | **Per-athlete RPE** (1–10) added to attendance, entered by the coach after a session for athletes who trained; it replaces the session effort in that athlete's load (session-RPE = minutes × RPE) and in the overload warnings. This is new athlete data beyond the six essential fields, decided by the product owner / head coach for the local single-machine use; the club's formal approval is still pending and the column must be dropped if it is not given. Supersedes the "no per-athlete RPE" part of the 2026-12-08 decision | Product owner / head coach (club approval pending) |
| 2026-12-28 | **Easier daily use (HCI review, packages A and B).** Phones: a "Περισσότερα" sheet reaches every section, the language and signing out; fields use 16 px text (no zoom on iPhone) and buttons are 40–44 px. New sessions open on the tapped day with the times of the latest session on that weekday (otherwise 18:00 for 1 h 45), the end follows the start, optional fields are folded. The session page has four steps (Πλάνο, Παρουσίες, Κολύμβηση, Κλείσιμο) and opens on the one that fits the time. Attendance is by exception. RPE is asked when closing the session, never copied from the intensity without a tap. Nothing is compulsory: closing a session is the coach's call and stops the reminder (sessions of the last 14 days, matches without a result of the last 30) | Product owner |
| 2026-12-28 | **Swum metres.** Coaches record what the team swam in each session as sets (rounds × repetitions × distance, optional zone Z1–Z5), typed the way they write them ("5 χ 200μ 3 χ 4 χ 100μ"). The *Κολύμβηση* tab shows metres per day of the week and per week of the month, stacked by zone; sets of sessions that have not started yet count as planned and are faded. Team level only, no athlete data; metres are for an athlete who does the whole session. Metres are not weighted by zone and do not change the training load (minutes × effort) | Product owner |
| 2026-12-19 | **Club session structure** (head coach, via product owner): a training session lasts **1 h 45**; the first part is swimming and/or technique, the second shooting, tactics or team defence/offence work. The planner keeps 105′ whatever the weekly load (load changes content and intensity), puts shooting in the second part on Tuesdays and Fridays, merges blocks shorter than 10′, and adapts only around games: the team's scheduled matches and friendlies count like competition days (no session that day, 60′ activation the day before, 75′ recovery the day after). Supersedes the load-based 75–120′ afternoon length of 2026-12-12 | Product owner / head coach |
| 2026-12-18 | **Admin MFA switched OFF in the cloud** at the product owner's request (authenticator entries were lost; codes found tiring). Admins now sign in with email + password only. Known risk: admin accounts see all teams and can invite users, so admin passwords must be strong and unique. Turn back on with `update public.platform_settings set value = 'true' where key = 'require_admin_mfa';` (each admin then enrols an authenticator at the next sign-in). Overrides the "admin MFA on" condition of the cloud-deployment decision | Product owner |
| 2026-12-18 | **Cloud deployment with real data.** The club has confirmed (reported by the product owner) that athletes' names and sports data (rosters, training, attendance, RPE, ergometric results, match statistics) may be processed in a hosted deployment, so coaches can use the app on their phones. **Not allowed:** phone numbers, email addresses, home addresses or other contact data of athletes (none exist in the schema). Hosting on free plans: Supabase (database + auth, EU region) and Vercel (web app); the app is installed on phones as a web app (no app stores). Before real data goes online: no synthetic `@example.test` accounts, admin MFA on, sign-ups closed (invite-only). Supersedes the 2026-12-04 "will not go live" decision. The AI assistant stays off (separate decision AI-1) | Product owner (club confirmation) |
| 2026-12-18 | **AI assistant Phase A** started (product owner): one assistant with working contexts, *Coaching* and *Scientific research* enabled; no athlete data is used or sent (names typed by the user are replaced server-side); literature from Europe PMC with Crossref DOI verification; knowledge library of verified sources and coaching notes; model `claude-opus-5-5` through the Anthropic API from the server only; platform kill switch **off** by default; every tool call logged. Full design and later phases (athlete data, sleep, PhD data) in [docs/ai](ai/AI_PRODUCT_REQUIREMENTS.md); those still need decisions AI-1…AI-3 | Product owner |
| 2026-12-13 | Head coach's swimming preferences: sets use the 20 m pool width (every distance a multiple of 20 m) and repetitions of at most 200 m; paddles and heavy balls are part of the library. Session effort (`training_sessions.intensity`) moves to a **1–10** scale (existing values doubled). Per-athlete overload warnings are **derived from attendance** (minutes × session effort of team sessions attended; acute:chronic ratio > 1.3 caution, > 1.5 overload, or 3+ sessions of effort ≥ 8 in 7 days) — no new athlete data and no athlete-reported RPE, consistent with the 2026-12-08 decision | Product owner / head coach |
| 2026-12-12 | Training **periodisation** (Περιοδισμός) from season targets. One squad can carry several planning tracks (e.g. Κορασίδες and Νεάνιδες, each an age group with its own targets and a U14 or U16 load profile). Weeks are generated backwards from A/B targets (general → specific → pre-competition → taper → competition → recovery, 3:1 load wave); a track does not taper for another track's targets, and on joint days the group that tapers gets a light individual block while the other keeps loading. Coaches may edit any week (kept on regeneration) and turn a week into sessions with plan blocks. Training zones Z1–Z5 hold the club's reference text (heart-rate / lactate ranges as descriptions) and pace ratios to CSS — **no physiological measurements of athletes** are stored | Product owner / head coach |
| 2026-12-10 | Private calendar feed (iCal) for staff: one secret, read-only, revocable link per user with the sessions and matches of the teams they currently coach. **No athlete data** in the feed. Only a SHA-256 hash of the token is stored; the link is shown once. The token sits in the URL (inherent to calendar subscriptions), so anyone holding the link sees the schedule until it is revoked or regenerated | Product owner |
| 2026-12-10 | Dashboard "needs attention" card for coaches: 3+ unexcused absences in a row, planned load spike (> 30 % week on week), testing days of the last 30 days without results, matches in the next 7 days without a final plan, sessions in the next 7 days without a plan or objectives. Computed on page load with the user's session (RLS), nothing stored | Product owner |
| 2026-12-09 | Ergometric targets (στόχος / ελάχιστο) are set per test and **age group** by head coaches; results are coloured against them. Targets are club standards, not individual goals | Product owner |
| 2026-12-08 | Training load is planned team load (minutes × coach-set intensity); no per-athlete RPE or wellness data, which would need a club decision on health data (Q23) | Product owner |
| 2026-12-07 | NOV crest used as the platform logo; club colours navy #211452 and red #E30613 (sampled from the crest) | Product owner |
| 2026-12-07 | Greek wording: no anglicisms where a Greek term exists («τεχνικό επιτελείο», «αποστολή αγώνα»); sport terms in common use stay (σουτ, πέναλτι, τάιμ άουτ, ασίστ, μπλοκ) | Product owner |
| 2026-12-07 | Local development address `http://nov-waterpolo.localhost:3000` (no hosts-file change needed) | Product owner |
| 2026-12-07 | Ergometric tests (Εργομετρικά) added. Default catalogue holds **performance measures only** (times, distances, jumps, velocities). Physiological measures (heart rate, lactate, VO2max) may be health data under GDPR art. 9 and need the club's / DPO's approval before they are added | Product owner (DPO approval pending, see Q23) |
| 2026-12-02 | Unresolved organisational items use documented placeholders and synthetic development accounts. No real emails or credentials are invented | Product owner |

## Open questions

| # | Question | Current handling |
|---|----------|------------------|
| Q1 | Formal approval of real athlete data processing: data controller, DPO, DPIA, data processing agreement | ✅ Club confirmation 2026-12-18 for names + sports data, no contact data (see decisions log). Keep the written confirmation and the providers' data processing agreements on file |
| Q2 | Which other NOV teams and age categories, and which birth-year rules apply per competition? | Not needed for the pilot; configurable when added |
| Q3 | Who is the club admin, and what are the real emails of Isidora and the assistant coaches? | Placeholders: `club.admin@example.test`, `head.coach@example.test`, `assistant.coach@example.test` |
| Q4 | Which devices are used at the pool and at matches? | Test on recent iPad and phones |
| Q6 | Login method: password, magic link, Google? | Email + password and magic link |
| Q11a | Is medical certificate expiry tracking needed, and who may see it? | Deferred |
| Q11b | Are contacts and guardian details needed in the platform? Photo approval? | Deferred / photos off |
| Q12 | Rules of the Korasides competitions (roster limit, periods, overtime, penalties, cap numbers, birth years) | Admin enters per competition; seed uses clearly synthetic values |
| Q13 | Live tracking: who records, how many devices, shot location? | Phase 3 |
| Q14 | May we store names and cap numbers of opposing players? | Phase 1 stores only opponent team + free-text notes |
| Q15 | Club colours and logo permission | ✅ Crest and colours provided by the club (2026-12-07) |
| Q16 | Video platform used today | Phase 4 |
| Q17 | Existing data to migrate | CSV import of the six essential fields |
| Q18 | Email announcements in MVP? | In-app only |
| Q19 | Expected report formats | Own templates |
| Q20 | Venues and pool sizes | Venues table with dimensions |
| Q22 | Target date for the pilot | Not set |
| Q23 | May physiological test measures (heart rate, lactate, VO2max, body composition) be recorded, and who may see them? | Not collected; performance tests only |
