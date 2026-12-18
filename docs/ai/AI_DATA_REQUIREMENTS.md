# NOV AI Sports Science Assistant: data requirements

**Status:** Draft proposal for review, 2026-12-18. This document inventories the data that **already exists** (brief §3: "inspect the existing database before proposing new tables") and proposes only what is missing. Every new personal-data field needs a club decision (project rule: data minimisation).

## 1. Inventory of existing data, mapped to the brief

Legend:
- ✅ available
- 🟡 partial or derivable
- ⛔ excluded by an existing club decision
- ❌ missing

| Brief category | Item | Status | Where it lives today |
|---|---|---|---|
| Identity | Athlete identifier, name, DOB, position, cap, status | ✅ | `athletes`, `athlete_team_assignments` (with `starts_on` / `ends_on`) |
| Anthropometric | Height, weight, body composition, growth | ⛔ | Excluded (Q23, decision 2026-12-11) |
| Maturation | Biological maturation, maturity offset | ⛔ | Needs height and sitting height, so excluded with Q23. Only chronological age and age group are available |
| Training age | Years in water polo or swimming | ❌ | Not stored. Needs a club decision (new athlete field) |
| Swimming tests | 25, 50, 100, 200, 300, 400 m free; 10×50 m | ✅ | `ergo_tests` codes `swim_*` + `ergo_results` |
| Swimming tests | 15 m and 20 m sprint | 🟡 | 20 m covered by the RSA repetitions (`rsa_20_1..5`). 15 m missing; addable as a catalogue test (no schema change) |
| Aerobic / CSS | Critical swim speed, paces | ✅ derived | `computeCss` from the 100 m and 300 m (or 400 m) tests |
| Repeated sprint | RSA 5 × 20 m best, mean, fatigue index, decrement | ✅ derived | `computeRsa` |
| Water polo tests | Vertical jump in water, 25 m with ball, shot velocity, intermittent swim test | ✅ | `water_jump`, `swim_25_ball`, `shot_velocity`, `intermittent_swim` |
| Water polo tests | Eggbeater endurance, repeated eggbeater, technical skill scores | 🟡 | Addable as catalogue tests (`unit` `s` / `reps` / `points`). Protocols to be defined |
| Dryland | CMJ, medicine ball throw | ✅ | `cmj`, `medball_throw` |
| Dryland | Strength (1RM or estimated), agility, core, mobility, sprint | 🟡 | Catalogue supports units `kg`, `reps`, `s`, `cm`. Tests to be added by the head coach |
| Physiological | HR, HRV, lactate, VO2max | ⛔ | Excluded until DPO approval (decision 2026-12-07, Q23) |
| Internal load | Session-RPE per athlete | ✅ | `training_attendance.rpe` (1–10, local decision 2026-12-07, club approval pending) × session minutes |
| Internal load | Planned session effort | ✅ | `training_sessions.intensity` (1–10) |
| External load | Swimming volume (m) | 🟡 | Planned volume is derivable from `session_blocks` and the swim-set generator. Completed volume is not recorded |
| External load | Strength-training volume | 🟡 | Session blocks have a kind and minutes. No sets, reps or loads |
| Exposure | Training duration, attendance, lateness | ✅ | `training_sessions`, `training_attendance` |
| Exposure | Match minutes | 🟡 | Derivable from `match_roster` (starters) and `match_events` (substitution, goalkeeper change) with clock and period. Needs a tested function |
| Match | Goals, shots, assists, steals, turnovers, exclusions, penalties, saves, situation (even / man-up / man-down / counter / penalty), shot location | ✅ | `match_events` (append-only, verified via `verify_match_stats`); `playerStats`, `teamStats` |
| Match | Man-up and man-down efficiency | ✅ derived | `situation` on shots and exclusions |
| Plan | Periodisation (phase, load, zones, content), targets, groups | ✅ | `season_targets`, `training_weeks`, `training_groups`, `training_zones` |
| Sessions | Objectives, focus, blocks, drills | ✅ | `training_sessions`, `session_blocks`, `drills` |
| Sleep | Duration, quality, timing, consistency, diary, questionnaires | ❌ | Not stored (health data, new module needed, §5) |
| Wellness | Fatigue, soreness, stress, mood, perceived recovery | ❌ | Not stored (§5) |
| Menstrual cycle | — | ❌ | Not in the brief's list. Not proposed. Would need its own ethics and DPO decision |

**Conclusion:** the operational data needed for the coaching contexts largely exists. The main gaps are:

1. **Measurement metadata** (protocol versions, conditions, reliability): §3–4. No new personal data.
2. **Sleep and wellness**: §5. Health data of minors, gated by approval.
3. **Small derived functions**: match minutes, completed swim volume.

## 2. Principles

- **Reuse before adding.** New tests are catalogue rows (`ergo_tests`), not new tables.
- **One measurement model.** Every result keeps athlete, test, date and time, value, unit, protocol version, conditions, equipment, tester, data quality and notes (brief §3).
- **Comparability is explicit.** Two results are compared directly only if they share the same `protocol_version_id`. Otherwise the analytics tool returns `protocol_mismatch` and the agent must say so.
- **Within-athlete first.** Changes are judged against the test's typical error, then against club standards.

## 3. Proposed: measurement metadata (no new personal data)

Extend the ergometric module instead of creating a parallel one.

| Change | Purpose |
|---|---|
| New table `ergo_protocols` (`test_id`, `version`, `description`, `valid_from`, `retired_at`, `created_by`). `ergo_tests.protocol` stays as the current description for display | Versioned protocols. A result points to the version it was measured under |
| `ergo_session_tests` (already exists) gains `protocol_id`, `equipment` (text, for example "hand timing", "radar model X", "touch pads"), `conditions` (jsonb: pool, pool length, water temperature, time of day, preceding session) | The conditions of each test on a test day |
| `ergo_results` gains `attempt` (smallint) and `quality` (`ok` / `estimated` / `invalid`), plus `measured_at` (timestamptz) where the time matters | Data quality. Several attempts per test where the protocol says "best of 3" (shot velocity) |
| `recorded_by` already exists | Person responsible |
| New table `ergo_reliability` (`test_id`, `protocol_id`, `typical_error`, `unit`, `source` (`club_retest` / `literature`), `reference`, `n`, `measured_on`) | Typical error (TE) and smallest worthwhile change (SWC) used to judge whether a change is real |

How reliability is obtained:

- **Preferred:** a club test–retest on two days within one week, under the same protocol, for the main tests. The TE is computed in the app.
- **Fallback:** values from the literature, recorded with their reference and population, and flagged as such.

The agent always reports which kind it used.

## 4. Proposed: derived data (functions, not tables)

| Function | Inputs | Output |
|---|---|---|
| `matchMinutes(roster, events, rules)` | Starters, substitutions, goalkeeper changes, period length from `competitions` | Minutes played per athlete per match |
| `completedSwimVolume(session)` | Session blocks + swim sets, adjusted by attendance and lateness | Estimated metres per athlete. Labelled *estimated* |
| `typicalError(pairs)`, `swc(sd, factor)` | Test–retest pairs, between-athlete SD | TE and SWC with CI |
| `trend(series)` | Dated results under one protocol | Slope per month, CI, `n`, warning if `n < 3` |
| `withinAthleteZ(series, value)` | The athlete's own history | z-score, only when there are at least 8 observations |

All of these live in `domain/` files with vitest tests and named method versions.

## 5. Proposed: sleep and wellness module (gated)

**Not to be built before decision AI-2.** These are health data under GDPR art. 9, of minors.

### 5.1 Data model

Minimal, with every field justified by a research or coaching question.

| Table | Fields | Notes |
|---|---|---|
| `wellness_instruments` | code, name, version, language, licence, items (jsonb), scoring rules (jsonb), reference | The instrument catalogue. Validated questionnaires are chosen by the researcher. Candidates to evaluate include a consensus sleep diary and athlete sleep-screening questionnaires; their licences and validation in Greek adolescents must be checked |
| `wellness_entries` | athlete, instrument, date, answers (jsonb), score(s) computed by the app, `source` (`self_report` / `coach_entered` / `device`), entered_at, entered_by | One row per athlete per instrument per day |
| `sleep_records` | athlete, night date, bed time, sleep onset, wake time, time in bed, total sleep time, sleep efficiency, latency, `source` (`diary` / `device`), device model, data quality | Wearable values are labelled with the device and treated as estimates |
| `wellness_consents` | athlete, scope (operational / research), granted by (athlete / guardian), date, document reference, withdrawn_at | No entry is accepted without an active consent for its scope |

### 5.2 Access

- **Head coach:** full access.
- **Assistant coaches:** an aggregated or flag-only view, unless the club decides otherwise.
- **Researchers:** only through the research export (Research Workspace §3).
- **The agent:** only in the *Sleep & Recovery* and *Training Planner* contexts, pseudonymised.

### 5.3 Collection

- Athletes have no accounts until Phase 4. Until then, entries are made by staff from paper or form answers.
- An athlete-facing form, if wanted, is a separate decision about athlete accounts.

### 5.4 Retention

Operational wellness data is deleted 12 months after the end of the season (proposal). Research copies follow the ethics-approved data-management plan.

### 5.5 Safety

Defined thresholds (for example very short sleep several nights in a row) produce a **prompt to talk to the athlete or refer to a professional**, never a diagnosis.

## 6. Data quality rules the agent must respect

| Situation | Required behaviour |
|---|---|
| Fewer than 3 dated results for a trend | Say "insufficient data", show the values |
| Different protocol versions | No direct comparison. Report both, explain |
| Change smaller than SWC or TE | "Within measurement variability" |
| Missing RPE | Load falls back to the session's planned effort (current rule); the agent says so |
| Athlete new to the team | Assignment `starts_on` limits the history, and the ratio is not judged for the first 14 days (current rule) |
| Rankings of adolescents | Only with a caveat on maturation and training age, and never as a selection basis |

## 7. Migration impact

The measurement-metadata changes (§3) are additive:

- columns are nullable, with defaults;
- existing results map to "protocol v1" by default;
- the CSS and RSA functions are unchanged.

After the migration: `npm run db:backup && npm run db:migrate && npm run db:types && npm run check`. On the local real-data machine, `db:reset` is never used.
