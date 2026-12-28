# 03 — Database Design (ERD & Table Definitions)

PostgreSQL 15+ on Supabase. All tables live in the `public` schema unless noted; helper functions in a private `app` schema (not exposed by PostgREST).

## 1. Conventions

| Convention | Rule |
|------------|------|
| Primary keys | `id uuid primary key default gen_random_uuid()`. Match events use **client-generated UUID v7** (time-ordered) for offline idempotency. |
| Tenant key | Every tenant-owned table has `organization_id uuid not null references organizations` — even when derivable through a parent — so RLS checks are one indexed lookup. A trigger checks it matches the parent. |
| Timestamps | `created_at timestamptz not null default now()`, `updated_at timestamptz not null default now()` (trigger `app.set_updated_at`). |
| Authorship | `created_by uuid references profiles(id)` on user-authored rows. |
| Soft delete | Business records are **archived** (`archived_at timestamptz`) not deleted, to preserve history. Hard delete only for GDPR erasure (see §9). |
| Naming | `snake_case`, plural table names, enums in English (`goalkeeper`, `present`), translated in the UI. |
| Money/medical | Not stored. |
| Text search | Generated `search_text` column = `lower(unaccent(...))`, `pg_trgm` GIN index. Extensions: `pgcrypto`, `unaccent`, `pg_trgm`. |
| Migrations | `supabase/migrations/<timestamp>_<name>.sql`, written by hand or via `supabase db diff`, reviewed in PRs, never edited after merge. |

## 2. Enums (stable, code-level sets)

```sql
create type org_role          as enum ('club_admin', 'member');
create type staff_role        as enum ('head_coach', 'assistant_coach', 'analyst');
create type team_gender       as enum ('female', 'male', 'mixed');   -- covers girls/women and boys/men teams
-- person_gender: deferred (gender not collected in the pilot; implied by the team)
create type playing_position  as enum ('goalkeeper', 'centre_forward', 'centre_back', 'driver', 'wing', 'utility');
create type athlete_status    as enum ('active', 'injured', 'inactive', 'left_club');
create type roster_role       as enum ('regular', 'guest', 'trial');
create type season_status     as enum ('planned', 'active', 'archived');
create type session_status    as enum ('scheduled', 'completed', 'cancelled');
create type match_plan_status as enum ('draft', 'final');
create type attendance_status as enum ('present', 'absent', 'excused', 'late');
create type match_status      as enum ('scheduled', 'live', 'finished', 'postponed', 'cancelled');
create type stats_status      as enum ('not_tracked', 'in_progress', 'pending_review', 'verified');
create type team_side         as enum ('own', 'opponent');
create type match_event_type  as enum ('shot', 'steal', 'turnover', 'exclusion', 'penalty_foul',
                                       'timeout', 'substitution', 'sprint', 'goalkeeper_change',
                                       'period_start', 'period_end');
create type shot_outcome      as enum ('goal', 'saved', 'missed', 'blocked', 'post');
create type play_situation    as enum ('even', 'man_up', 'man_down', 'counterattack', 'penalty', 'shootout');
create type tactic_situation  as enum ('attack_6v6_4_2', 'attack_6v6_3_3', 'man_up_6v5', 'man_down_5v6',
                                       'defence_m_drop', 'defence_press', 'defence_zone',
                                       'counterattack', 'penalty', 'timeout', 'other');
create type visibility_scope  as enum ('private', 'team', 'organization');
create type consent_type      as enum ('data_processing', 'photo_internal', 'photo_public', 'video_analysis', 'communications');
```

## 3. ERD — Organisation, people, teams, training

```mermaid
erDiagram
  organizations ||--o{ departments : has
  organizations ||--o{ organization_members : has
  organizations ||--o{ seasons : defines
  organizations ||--o{ age_groups : defines
  organizations ||--o{ venues : has
  departments ||--o{ teams : groups
  age_groups ||--o{ teams : categorises
  teams ||--o{ team_seasons : "runs in"
  seasons ||--o{ team_seasons : contains
  team_seasons ||--o{ team_staff : "staffed by"
  profiles ||--o{ team_staff : "is"
  profiles ||--o{ organization_members : "is"
  profiles |o--o| athletes : "may log in as"
  organizations ||--o{ athletes : owns
  athletes ||--o| athlete_contacts : "restricted"
  athletes ||--o{ athlete_notes : "restricted"
  athletes ||--o{ athlete_guardians : has
  guardians ||--o{ athlete_guardians : "is guardian in"
  athletes ||--o{ consents : has
  athletes ||--o{ athlete_team_assignments : "assigned via"
  team_seasons ||--o{ athlete_team_assignments : "roster"
  team_seasons ||--o{ training_series : schedules
  training_series ||--o{ training_sessions : generates
  team_seasons ||--o{ training_sessions : has
  venues ||--o{ training_sessions : hosts
  training_sessions ||--o{ training_attendance : records
  athletes ||--o{ training_attendance : attends
  training_sessions ||--o{ session_blocks : "planned as"
  drills ||--o{ session_blocks : "used in"
  training_plans ||--o{ plan_blocks : contains
  drills ||--o{ plan_blocks : "used in"
```

## 4. ERD — Matches, tactics, opponents, analysis

```mermaid
erDiagram
  team_seasons ||--o{ matches : plays
  opponents ||--o{ matches : "faced in"
  competitions ||--o{ matches : includes
  matches ||--o{ match_plans : "prepared by (versions)"
  match_plans ||--o{ match_plan_players : selects
  matches ||--o{ match_roster : "official roster"
  athletes ||--o{ match_roster : "plays in"
  matches ||--o{ match_events : logs
  match_roster ||--o{ match_events : "actor (own)"
  opponents ||--o{ opponent_players : has
  opponent_players ||--o{ match_events : "actor (opponent)"
  opponents ||--o{ opponent_reports : "scouted in"
  opponent_reports |o--o{ match_plans : "reused in"
  tactic_folders ||--o{ tactics : contains
  tactics ||--o{ tactic_frames : "animated by"
  tactics ||--o{ tactic_links : "attached to"
  match_plans ||--o{ tactic_links : uses
  training_sessions ||--o{ tactic_links : uses
  drills |o--o| tactics : "diagram"
  matches ||--o{ videos : "recorded in (P4)"
  videos ||--o{ video_tags : "tagged (P4)"
  match_events |o--o{ video_tags : "linked (P4)"
```

## 5. Table definitions

Legend: **PK** primary key, **FK** foreign key, **U** unique, **R** = restricted table (stricter RLS), phase in brackets.

> **Pilot (Phase 1) note.** The first migrations create only what the Korasides pilot needs: tenancy, club structure, athletes (six essential fields), assignments, training, attendance, competitions, opponents, matches and basic match preparation. Tables marked **Deferred** are designed here so the model stays coherent, but they are **not created** until the club approves the data and its access rules. Nothing in the schema is specific to Korasides: other teams are just more rows.

### 5.1 Tenancy & identity [P1]

**organizations**
| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| name | text | «Ναυτικός Όμιλος Βουλιαγμένης» |
| name_en | text | "Nautical Club of Vouliagmeni" |
| short_name | text | NOV |
| slug | text U | `nov` |
| timezone | text | default `Europe/Athens` |
| default_locale | text | default `el` |
| logo_path | text null | storage path |
| settings | jsonb | feature switches, e.g. `{"athlete_photos_enabled": false}` (photos off until the club approves) |
| created_at / updated_at | timestamptz | |

**departments** — `id`, `organization_id FK`, `sport text default 'water_polo'`, `name`, `name_en`, timestamps. U(`organization_id`, `sport`).

**profiles** (1:1 with `auth.users`, created by trigger on sign-up/invite)
| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK, FK → auth.users on delete cascade | |
| full_name | text | |
| locale | text | `el` / `en`, default `el` |
| avatar_path | text null | |
| last_seen_at | timestamptz null | |

**platform_admins** — `user_id uuid PK FK → profiles`, `created_at`, `created_by`. (SUPER_ADMIN)

**organization_members**
| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| organization_id | uuid FK | |
| user_id | uuid FK → profiles | |
| role | org_role | `club_admin` or `member` |
| status | text | `invited`, `active`, `suspended` |
| invited_by | uuid FK null | |
| U(organization_id, user_id) | | |

### 5.2 Club structure [P1]

**seasons** — `id`, `organization_id`, `name` («2026-27»), `starts_on date`, `ends_on date`, `status season_status`. U(`organization_id`,`name`). Check `ends_on > starts_on`. At most one `active` per org (partial unique index).

**age_groups** (club-configurable lookup)
| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| organization_id | uuid FK | |
| code | text | free text chosen by the club, e.g. `KORASIDES` |
| name_el / name_en | text | «Κορασίδες» / "Korasides (girls)" |
| gender_scope | team_gender | |
| description | text null | e.g. "Girls 15–17" — descriptive only |
| sort_order | smallint | |

Age groups carry **no eligibility logic**. Birth-year eligibility is a property of a **competition** (§5.7), because it changes per competition and per season. The pilot seeds a single age group (Κορασίδες).

**venues** — `id`, `organization_id`, `name` («Κολυμβητήριο ΝΟΒ»), `address`, `pool_length_m numeric(4,1)`, `pool_width_m numeric(4,1)`, `is_home bool`, `archived_at`.

**teams** (persistent identity)
| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| organization_id | uuid FK | |
| department_id | uuid FK | |
| name | text | «Γυναίκες Α΄» |
| name_en | text null | |
| short_name | text | |
| gender | team_gender | |
| age_group_id | uuid FK | |
| color_primary | text null | for UI chips |
| archived_at | timestamptz null | |

**team_seasons** (a team in one season — the unit of access control)
| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| organization_id | uuid FK | |
| team_id | uuid FK | |
| season_id | uuid FK | |
| label | text null | override display name |
| default_venue_id | uuid FK null | |
| U(team_id, season_id) | | |

**team_staff**
| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| organization_id | uuid FK | |
| team_season_id | uuid FK | |
| user_id | uuid FK → profiles | |
| role | staff_role | |
| starts_on / ends_on | date / date null | history of staff changes |
| U(team_season_id, user_id, role) where ends_on is null | | |

### 5.3 Athletes [P1]

**athletes** (one row per person, ever — never duplicated across seasons)
| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| organization_id | uuid FK | |
| first_name / last_name | text | Greek or as written |
| date_of_birth | date | needed for competition eligibility warnings & minor status |
| position | playing_position | |
| default_cap_number | smallint null | 1–99 check; competition cap range validated at match preparation |
| status | athlete_status | |
| photo_path | text null | private bucket; upload disabled while `athlete_photos_enabled = false` |
| search_text | text generated | unaccented lower names |
| archived_at / archived_by | timestamptz / uuid null | only club admins can set |
| created_by | uuid | head coach or admin |

**Pilot fields only.** These are **deliberately not stored** in the pilot: AMKA, home address, medical records, medical certificate expiry, nationality, gender (implied by the team), Latin names, federation ID, shooting hand, athlete login (`profile_id`, Phase 4). Any of them needs a club decision and a new migration.

`is_minor` is **computed** (`date_of_birth > current_date - interval '18 years'`) in a view, never stored.

**athlete_contacts** **R** **Deferred** — `athlete_id PK FK`, `organization_id`, `email`, `phone`, `emergency_contact_name`, `emergency_contact_phone`, `updated_at`. No home address unless the club needs it (data minimisation).

**guardians** **R** **Deferred** — `id`, `organization_id`, `first_name`, `last_name`, `email`, `phone`, `profile_id U null` (parent login, P4).

**athlete_guardians** **R** **Deferred** — `athlete_id FK`, `guardian_id FK`, `relationship` (`mother`, `father`, `legal_guardian`, `other`), `is_primary bool`, `receives_communications bool`. PK(`athlete_id`,`guardian_id`).

**consents** **R** **Deferred** (must exist before real minors' data is entered)
| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| organization_id | uuid | |
| athlete_id | uuid FK | |
| given_by_guardian_id | uuid FK null | null if athlete gave it herself (adult or ≥ 15 for digital services per Greek law — legal to confirm) |
| type | consent_type | |
| granted | bool | |
| granted_at / withdrawn_at | timestamptz | |
| document_path | text null | scanned signed form |
| recorded_by | uuid FK | |

**athlete_team_assignments** (roster membership with history)
| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| organization_id | uuid | |
| athlete_id | uuid FK | |
| team_season_id | uuid FK | |
| roster_role | roster_role | |
| cap_number | smallint null | team-season default cap |
| starts_on | date | |
| ends_on | date null | null = current |
| U(athlete_id, team_season_id) where ends_on is null | | |

**athlete_notes** **R** **Deferred** (per-athlete coaching notes) — `id`, `organization_id`, `athlete_id`, `team_season_id null`, `author_id`, `body text`, `visibility` (`staff` = all staff of the athlete's teams, `head_coach` = head coaches + club admins), timestamps. Never visible to athletes/parents.

**athlete_availability** [P2, Deferred] — `id`, `athlete_id`, `status` (`injured`, `ill`, `unavailable`), `from_date`, `to_date null`, `note` (short, non-medical). Deliberately no diagnosis field.

### 5.4 Training [P1, planner P2]

**training_series** (recurrence definition)
| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| organization_id / team_season_id | uuid FK | |
| weekdays | smallint[] | ISO weekdays 1–7 (implemented instead of an RRULE string: simpler, covers weekly patterns) |
| starts_on / until | date | |
| start_time / end_time | time | local Athens time |
| venue_id | uuid FK null | |
| defaults | jsonb | title, objectives |

Sessions are **materialised rows** generated by the RPC `create_training_series` (max horizon 400 days). Individual sessions can be edited (marked `is_series_exception`); `cancel_series_from` cancels a session and all following scheduled sessions of its series. This keeps attendance attached to real rows and avoids computing recurrences in every query.

**training_sessions**
| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| organization_id / team_season_id | uuid FK | |
| series_id | uuid FK null | |
| venue_id | uuid FK null | |
| starts_at / ends_at | timestamptz | check ends_at > starts_at |
| status | session_status | |
| title | text null | |
| objectives | text null | |
| description | text null | |
| intensity | smallint null | 1–5 |
| is_series_exception | bool | edited individually |
| created_by | uuid | |
| Index | (team_season_id, starts_at) | |

**training_session_staff** — PK(`session_id`, `user_id`), `role staff_role`.

**training_attendance**
| Column | Type | Notes |
|--------|------|-------|
| session_id | uuid FK | PK part |
| athlete_id | uuid FK | PK part |
| organization_id | uuid | |
| status | attendance_status | |
| minutes_late | smallint null | only when `late` |
| reason | text null | short; no medical detail |
| recorded_by / recorded_at | uuid / timestamptz | |

Trigger: athlete must be on an active assignment of the session's team season on that date (guests can be added explicitly).

**session_notes** **R** — `id`, `session_id`, `author_id`, `body`, timestamps. Staff only.

**training_plans** [P2] — `id`, `organization_id`, `owner_id`, `name`, `description`, `is_template bool`, `visibility visibility_scope`, `total_minutes` (generated from blocks via trigger).
**plan_blocks** [P2] — `id`, `plan_id`, `position smallint`, `title`, `minutes`, `drill_id null`, `tactic_id null`, `notes`.
**session_blocks** [P2] — same shape as `plan_blocks` but on a `session_id`. Applying a template **copies** blocks into the session, so later template edits don't rewrite history.

### 5.5 Drill library [P2]

**drill_categories** — lookup per org: `id`, `organization_id`, `code`, `name_el`, `name_en`, `sort_order`. Seeded with the 11 requested categories.
**drills**
| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| organization_id | uuid | |
| name | text | |
| description / objective | text | |
| difficulty | smallint | 1–5 |
| duration_minutes | smallint | |
| min_athletes / max_athletes | smallint null | |
| equipment | text[] | |
| instructions | jsonb | ordered steps `[{text}]` |
| video_urls | text[] | links only (validated https) |
| coaching_notes | text null | |
| tactic_id | uuid FK null | optional board diagram |
| visibility | visibility_scope | |
| created_by | uuid | |
| search_text | tsvector/ text generated | name + description, unaccented |

**drill_category_links** — PK(`drill_id`,`category_id`).
**drill_media** — `id`, `drill_id`, `storage_path`, `caption`, `position`.
**drill_favorites** — PK(`user_id`, `drill_id`).

### 5.6 Tactics [P2]

**tactic_folders** — `id`, `organization_id`, `parent_id null`, `name`, `owner_id`, `visibility`.
**tactics**
| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| organization_id | uuid | |
| folder_id | uuid FK null | |
| team_season_id | uuid FK null | when visibility = team |
| name / description | text | |
| situation | tactic_situation | |
| pool_preset | text | `women_25x20`, `men_30x20`, `custom` |
| tags | text[] | |
| visibility | visibility_scope | |
| schema_version | smallint | board JSON schema |
| duplicated_from_id | uuid FK null | lineage |
| owner_id | uuid | |

**tactic_frames** — `id`, `tactic_id`, `position smallint`, `duration_ms int default 1500`, `data jsonb` (tokens, drawings, annotations — Zod-validated), `caption text null`. U(`tactic_id`,`position`).
**tactic_links** — `id`, `tactic_id`, `training_session_id null`, `match_plan_id null`, `note`; check exactly one target is not null.

### 5.7 Competitions, opponents, matches [P1 schedule, P2 prep, P3 events]

**competitions** [P1] — every match rule is configuration. There is **no default roster size** and no senior-rule assumption; the admin fills these in when creating the competition.

| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| organization_id / season_id | uuid FK | |
| name | text | e.g. «Πανελλήνιο Πρωτάθλημα Κορασίδων» |
| level | text | `domestic_league`, `domestic_cup`, `european`, `friendly`, `youth`, `tournament` |
| gender | team_gender | |
| birth_year_from / birth_year_to | smallint null | eligibility window; outside → warning in roster selection, not a hard block |
| roster_max | smallint not null | maximum players on the match sheet (check 7–20) |
| roster_min | smallint not null | minimum (≥ 7) |
| field_players | smallint not null default 6 | players in the water besides the goalkeeper (starting seven = 1 + this) |
| periods | smallint not null | |
| period_seconds | int not null | |
| overtime_rule | text not null | `none`, `extra_periods`, `penalty_shootout`, `extra_periods_then_shootout` |
| overtime_periods / overtime_period_seconds | smallint / int null | when extra periods are used |
| shootout_shooters | smallint null | penalty shoot-out size, when used |
| timeouts_per_team | smallint null | |
| cap_number_min / cap_number_max | smallint not null | allowed cap range |
| goalkeeper_caps | smallint[] not null | convention, e.g. `{1,13}`; a hint during preparation, warning if a GK has another cap |
| rules_notes | text null | anything not modelled (e.g. penalty rule specifics) |

Seeds use clearly synthetic rule values, marked "SYNTHETIC — confirm with club" in `rules_notes`.

**opponents** [P1] — `id`, `organization_id`, `club_name`, `team_name`, `short_name`, `city`, `country char(2)`, `logo_path null`, `notes`. (One row per opposing *team*, e.g. "Ολυμπιακός Γυναίκες".)

**opponent_players** [P3, needs Q14] — `id`, `opponent_id`, `name`, `cap_number null`, `position null`, `shooting_hand null`, `notes` (short tactical note). Minimal data about non-members.

**matches**
| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| organization_id / team_season_id | uuid FK | |
| opponent_id | uuid FK | |
| competition_id | uuid FK null | |
| round_label | text null | «Αγωνιστική 5» |
| starts_at | timestamptz | |
| venue_id | uuid FK null / venue_text text null | away pools may not be in `venues` |
| is_home | bool | |
| status | match_status | |
| own_score / opponent_score | smallint null | |
| period_scores | jsonb null | `[{p:1,own:3,opp:2},…]` for manually entered results |
| score_source | text | `manual` or `events` |
| stats_status | stats_status | only `verified` feeds analytics |
| tracking_level | text | `none`, `basic` (goals only), `full` |
| notes | text null | |

**match_plans** [P1 basic, P2 versions] — `id`, `organization_id`, `match_id`, `version_no smallint default 1`, `name`, `status` (`draft`, `final`; partial unique: one final per match), `pre_match_notes text`, `opponent_notes text` (opponent information for this match), `game_plan text` (P2), `opponent_report_id FK null` (P3), `created_by`, timestamps. The Phase 1 UI keeps one plan per match; the schema already allows versions.

**match_plan_players** [P1] — PK(`match_plan_id`,`athlete_id`), `organization_id`, `cap_number smallint`, `is_starter bool`, `is_goalkeeper bool`, `note`. U(`match_plan_id`,`cap_number`). Players selected but not starting are the **substitutes**. The whole plan is saved atomically by RPC `save_match_plan(...)`, and finalising validates against the match's competition: roster between `roster_min` and `roster_max`, starters = 1 goalkeeper + `field_players`, caps unique and within the cap range, athletes on the team-season roster. Drafts may be incomplete; only *final* plans must be valid. Warnings (not errors): no reserve goalkeeper, goalkeeper not wearing a `goalkeeper_caps` number, athlete outside the birth-year window.

**match_roster** [P3] — official roster (in Phase 1 the *final* match plan plays this role) for the match (copied from the final plan or entered directly): `id`, `match_id`, `athlete_id`, `cap_number`, `is_starter`, `is_goalkeeper`. U(`match_id`,`athlete_id`), U(`match_id`,`cap_number`). Statistics "games played" = rows here.

**match_events** [P3, implemented 2026-12-06 in simplified form: actor / secondary / goalkeeper athlete columns, no opponent player ids; `situation` is always from NOV's point of view; period 9 = penalty shoot-out, excluded from statistics; score derived at verification] — append-only
| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | client-generated UUID v7 |
| organization_id / match_id | uuid FK | |
| period | smallint | 1–4, 5+ = extra/shoot-out |
| clock_seconds | smallint null | seconds **remaining** in period |
| side | team_side | team performing the action |
| type | match_event_type | |
| actor_athlete_id | uuid FK null | own player performing it |
| actor_opponent_player_id | uuid FK null | opponent player (optional) |
| secondary_athlete_id | uuid FK null | assist (shot), drawn-by (exclusion/penalty), sub out |
| secondary_opponent_player_id | uuid FK null | |
| goalkeeper_athlete_id | uuid FK null | our GK facing an opponent shot |
| goalkeeper_opponent_player_id | uuid FK null | |
| shot_outcome | shot_outcome null | required when type = shot |
| situation | play_situation null | |
| blocked_by_athlete_id | uuid FK null | |
| location_x / location_y | numeric(4,2) null | metres from centre of pool |
| goal_zone | smallint null | 1–9 target grid |
| notes | text null | |
| device_id / device_seq | text / int | offline ordering & debugging |
| recorded_by | uuid | |
| created_at | timestamptz | server receive time |
| client_created_at | timestamptz | device time |
| voided_at / voided_by / void_reason | | "undo" |

Checks: `type = 'shot'` ⇔ `shot_outcome is not null`; at most one of `actor_athlete_id`/`actor_opponent_player_id`; own-side actor must be on `match_roster`. Index (`match_id`, `period`, `clock_seconds desc`) and partial index `where voided_at is null`.

**How the requested event buttons map to the canonical model** (avoids double counting — a goal is *one* row, not a "shot" plus a "goal"):

| UI button | Stored as |
|-----------|-----------|
| Goal | `shot`, outcome `goal` (+ optional assist in `secondary_athlete_id`) |
| Shot on target (saved) | `shot`, outcome `saved` |
| Missed shot | `shot`, outcome `missed` or `post` |
| Blocked shot | `shot`, outcome `blocked` (+ `blocked_by_athlete_id` if our defender) |
| Save (our GK) | opponent `shot`, outcome `saved`, `goalkeeper_athlete_id` = our GK |
| Assist | `secondary_athlete_id` on a goal |
| Steal | `steal` |
| Turnover | `turnover` |
| Exclusion (committed) | `exclusion`, actor = excluded player, side = their team |
| Exclusion earned | same `exclusion` row; `secondary_*` = player who drew it |
| Penalty earned | `penalty_foul`, `secondary_*` = player who drew it |
| Penalty scored / missed | `shot` with `situation = penalty`, outcome `goal` / `saved` / `missed` |
| Timeout | `timeout`, side |
| Substitution | `substitution`, actor = in, secondary = out |

**match_lineups over time** — derived from `match_roster` + `substitution`/`goalkeeper_change` events (needed later for "minutes in water" and plus/minus; not in Phase 3 scope).

### 5.8 Opponent analysis [P3]

**opponent_reports** — `id`, `organization_id`, `opponent_id`, `match_id null`, `title`, `version_no`, `based_on_report_id FK null` (reuse chain), `summary`, `strengths text`, `weaknesses text`, `tactical_notes text`, `key_players jsonb` (`[{opponent_player_id, note}]`), `video_urls text[]`, `author_id`, timestamps.

### 5.9 Communication & audit [P1]

**announcements** — `id`, `organization_id`, `title`, `body` (markdown, sanitised), `pinned bool`, `published_at`, `expires_at null`, `audience` (`staff`, `athletes`, `guardians`, `all` — non-staff audiences active in P4), `author_id`.
**announcement_targets** — PK(`announcement_id`, `team_season_id`); none = whole organisation.

**audit_log** (written only by triggers; `security definer`; no update/delete grants)
| Column | Type | Notes |
|--------|------|-------|
| id | bigint identity PK | |
| organization_id | uuid null | |
| table_name | text | |
| record_id | uuid | |
| action | text | `insert`, `update`, `delete`, plus domain actions e.g. `match_finalised`, `csv_import` |
| actor_id | uuid null | `auth.uid()` |
| occurred_at | timestamptz | |
| changed_fields | text[] | |
| old_values / new_values | jsonb | restricted columns (contacts, notes body) are **redacted** |

Audited tables: athletes, athlete_contacts (redacted), athlete_team_assignments, team_staff, organization_members, consents, training_attendance, matches, match_events (voids), match_plans (final flag).

**data_imports** — `id`, `organization_id`, `kind` (`athletes_csv`), `file_name`, `rows_total`, `rows_ok`, `rows_failed`, `errors jsonb`, `created_by`, `created_at`.

### 5.9a Training additions (migration `20261208000100_training_plus`)

`training_sessions.focus text[]` (subset of swimming, technique, tactics, shooting, physical, game, goalkeeping, recovery; checked by `app.valid_training_focus`) and `training_sessions.rating smallint 1–5` (coach's rating of the session — team level, not athlete data). RPC `copy_training_week(team_season, from_monday, to_monday)` copies non-cancelled sessions and their plan blocks, keeping the Athens local time (security invoker; coaches only).

**Load formula (TS, `features/training/domain/load.ts`):** load = minutes × intensity per session; sessions without an intensity count in minutes, not in load; minutes are split evenly between a session's focus areas; a week-on-week load increase above 30 % is flagged.

**Attendance report (`domain/attendance-report.ts`):** rate as §8; streak = consecutive present/late records back from the latest record (excused does not break it, unrecorded sessions are skipped); follow-up flag at 3 consecutive unexcused absences.

### 5.9b Ergometric tests (migration `20261207000100_ergometrics`)

**ergo_tests** — per-organisation catalogue: `code` (unique per org), `name_el`, `name_en`, `category` (swimming, water_specific, strength_power, endurance, other), `unit` (s, m, cm, km_h, reps, kg, points), `better` (lower | higher), `decimals`, `protocol`, `sort_order`, `archived_at`. Seeded for every organisation by `app.seed_ergo_tests` (performance measures only).

**ergo_sessions** — a testing day: `team_season_id`, `test_date`, `title`, `notes` (organisation derived by trigger). **ergo_session_tests** — the battery of tests for the day, ordered by `position`.

**ergo_results** — `session_id`, `test_id`, `athlete_id`, `value numeric(10,3)` (times in seconds), unique per session × test × athlete. A BEFORE trigger derives organisation and team season, checks the test belongs to the session and the athlete was on the team on the test date, and stamps `recorded_by`. Audited.

RPC `create_ergo_session(team_season, date, title, notes, test_ids[])` creates a day with its tests atomically (security invoker).

### 5.9c Ergometric targets (migration `20261209000100_ergo_targets`)

**ergo_targets** — `test_id`, `age_group_id`, `target_value`, `basic_value` (optional minimum), unique per test × age group; organisation derived from the test. A trigger checks the age group belongs to the same organisation and that the minimum is on the easier side of the target (23514). Members read; head coaches (any team of the club) and club admins write. Levels (TS, `targetLevel`): *target* if the result meets the target, *basic* if it meets the minimum, otherwise *below*. 6 pgTAP tests.

### 5.9e CSS & RSA tests (migration `20261211000100_ergo_css_rsa`)

Catalogue additions (all organisations): `swim_300_free` and `rsa_20_1` … `rsa_20_5` (one test per sprint so they can be entered in the grid). Derived in TS (`features/ergometrics/domain/endurance.ts`), nothing stored:

- **CSS** = (d_long − d_short) / (t_long − t_short) m/s from the shortest and longest of 100 / 200 / 300 / 400 m the athlete swam that day; pace over d m at p % = d / (CSS × p); zone table at 90–110 %.
- **RSA** (≥ 2 valid sprints): best, worst, mean; fatigue index = (worst − best) / best × 100; decrement = (sum / (best × n) − 1) × 100.
- Coaching groups (club template v12.2 defaults): speed S1 ≤ 12.5″ / S2 ≤ 14.0″ / S3 by best 20 m; aerobic A1 ≤ 41.5″ / A2 ≤ 46.5″ / A3 by 40 m pace at CSS; decrement < 8 % good, ≤ 14 % fair, else poor.

### 5.9f Periodisation (migration `20261212000100_periodization`)

- **training_zones** — per organisation, `code` Z1–Z5, names and content (el/en), `hr_text` / `lactate_text` (reference descriptions, not measurements), `pace_ratio_fast` / `pace_ratio_slow` (pace = CSS pace × ratio; null = open-ended). Seeded by `app.seed_training_zones` (also on organisation creation). RLS: members read, head coaches update, admins insert/delete.
- **age_groups.training_profile** — `u14` (Z1+Z2 > 58 %, Z5 < 6 %) or `u16` (≈ 18 % Z4, ≈ 50 % aerobic).
- **season_targets** — team season, optional `age_group_id` (planning track; null = the team's own age group), title, kind, priority A/B/C, `starts_on`–`ends_on` (≤ 30 days), notes.
- **training_weeks** — team season, age group (track), `week_start` (Monday), phase, load 1–10, `z1`…`z5` (sum 100), `swim_long` / `swim_short` / `technique` / `tactics` / `games` (sum 100), notes, `is_manual` (kept when the plan is regenerated). Unique per (team season, age group, week).
- **training_groups** (`level` or `swim`) and **training_group_members** — an athlete must be on the active roster and in at most one group per kind.
- RLS: targets and weeks — view `can_view_team_season`, write `can_manage_team_season`; groups — view `can_view_team_season`, write `can_coach_team_season`. 16 pgTAP tests.
- Plan generation and the week template are pure TS (`features/periodization/domain`); creating a week's sessions inserts `training_sessions` + `session_blocks` with the user's session and refuses weeks that already have sessions.

- **Training calendar** (`/training/calendar`, nothing stored): month grid with each day's phase, targets, scheduled sessions and the planned week template (mornings Mon/Wed/Fri, joint Thu–Sat). For every swimming block of the selected day it suggests a set from the library in `features/periodization/domain/swim-sets.ts` (20 m widths, repetitions ≤ 200 m, paddles and heavy balls) — same zone, volume sets in preparation/recovery and quality sets in the run-in, fewer reps when tapering, U14 sprint volume capped, repetitions scaled to the block's minutes, rotated by date — with target times per repetition from each swim group's median CSS pace.

### 5.9g Effort scale and athlete load (migration `20261213000100_effort_scale`)

`training_sessions.intensity` is now the coach-set session effort **1–10** (values from the 1–5 scale were doubled). Planned load = minutes × effort. Per-athlete load is computed in TS (`features/training/domain/athlete-load.ts`) from `training_attendance` (present / late) over the last 28 days: acute = 7-day load, chronic = 28-day load / 4, ratio = acute / chronic (judged after 14 days of history). Caution above 1.3, overload above 1.5, or 3+ sessions of effort ≥ 8 in 7 days; shown on the training load page and in the dashboard "needs attention" card. Nothing is stored.

### 5.9h Athlete RPE (migration `20261214000100_athlete_rpe`)

`training_attendance.rpe` smallint 1–10, only allowed when status is present or late (cleared by the app when the status changes to absent/excused). Existing attendance RLS applies (view: `can_view_team_season`; write: `can_coach_team_season`). Athlete load uses `rpe` when recorded, otherwise the session effort; the load page shows each athlete's mean RPE of the last 7 days. 5 pgTAP tests.

### 5.9i AI assistant, Phase A (migrations `20261215000100_ai_assistant`, `20261215000200_ai_message_meta`)

Design: [docs/ai/AI_ARCHITECTURE.md](ai/AI_ARCHITECTURE.md) §7 and [AI_KNOWLEDGE_BASE.md](ai/AI_KNOWLEDGE_BASE.md) §3.

- `platform_settings.ai_assistant_enabled` (default `false`) and `app.ai_enabled()`: kill switch; no conversation or message can be inserted while it is off.
- **ai_conversations** (`owner_id`, `organization_id`, `context` — one of the seven working contexts, optional `team_season_id`, `title`). RLS: owner only for every command; insert also requires active staff of the organisation and, with a team season, `can_view_team_season`.
- **ai_messages** (`conversation_id`, `role` user/assistant/system, `content` jsonb = API content blocks, `model`, `usage`, `meta` = resolved citations / context). Owner of the conversation selects and inserts; no update or delete (removed with the conversation). Athlete names are replaced before storage.
- **ai_tool_calls**: append-only audit of every tool call (`tool`, `input`, `allowed`, `denial_reason`, `result_summary`, `duration_ms`). Insert by the actor; select by the actor or org admin; no update/delete; kept when a conversation is deleted.
- **kb_sources**: scientific references with registry-verified metadata (`doi` lower-case and unique per organisation, `pmid`, `verified_by` crossref/pubmed/europepmc/manual, `verified_at`), `visibility` organisation/private, generated accent-insensitive `search` tsvector. Audited. **kb_notes**: the head coach's coaching notes (author-owned, organisation/private). `search_knowledge(org, query, limit)` (security invoker) searches both.
- 15 pgTAP tests. No athlete data in any of these tables; embeddings (pgvector) wait for decision AI-5.

### 5.9j Swum sets (migration `20261228000100_session_swim_sets`)

**session_swim_sets** — `session_id` (cascade), `position` (unique per session), `rounds` 1–20, `reps` 1–100, `distance` 5–2000 m per repetition, `zone` Z1–Z5 or null, `variant` (same codes as the suggested swim sets), `metres` generated as rounds × reps × distance. Organisation and team season are filled from the session by trigger. RLS as `session_blocks`: `can_view_team_season` reads, `can_coach_team_season` writes. `save_session_swim_sets(session, sets jsonb)` (security invoker) replaces the sets of a session and returns the total metres. No athlete data. 11 pgTAP tests.

### 5.9d Private calendar feed (migration `20261210000100_calendar_feed`)

**calendar_feeds** — `user_id` (PK), `token_hash` (SHA-256 hex, unique), `created_at`, `last_used_at`. RLS: the owner selects and deletes; there is no insert/update policy and anon has no table grants. `create_calendar_feed()` (security definer, authenticated) creates or replaces the caller's link and returns the plain token once (32 random bytes, hex). `calendar_feed(token)` (security definer, **callable by anon**) hashes the token, records `last_used_at` and returns training sessions and matches from 30 days back to 180 days ahead for the team-seasons the owner is *currently* active staff of (active membership, assignment not ended, season not archived). Columns: kind, id, start, end, status, title, team, location, updated_at — no athlete data. An unknown token returns no rows. 11 pgTAP tests.

### 5.10 Phase 4 placeholders (not built until designed in detail)

`videos` (`id`, `match_id`/`training_session_id`, `provider`, `url` or `storage_path`, `duration_s`), `video_tags` (`video_id`, `t_start`, `t_end`, `match_event_id null`, `label`, `athlete_ids uuid[]`), `notifications`, `notification_preferences`, `push_subscriptions`.

## 6. Key views

| View | Purpose |
|------|---------|
| `v_athlete_current_teams` | athlete → current team seasons |
| `v_athlete_season_history` | one row per athlete × season with teams, games, attendance % |
| `v_team_season_roster` | roster with age, position, cap, status, `is_minor` |
| `v_attendance_summary` | per athlete × team season: counts per status and rates |
| `v_match_events_valid` | `match_events where voided_at is null` |
| `mv_player_match_stats` | per athlete × match aggregates (materialised, refreshed on finalisation) |
| `mv_team_match_stats` | per match aggregates |
| `mv_goalkeeper_match_stats` | per GK × match |

All views are created `with (security_invoker = true)` so RLS of the underlying tables applies. Materialised views can't carry RLS, so they are **not exposed** directly; they're read through `security invoker` functions that filter by `app.can_view_team_season()`.

## 7. Index plan (initial)

- Every FK column gets a b-tree index (Supabase linter enforces).
- `organization_id` on every tenant table (often composite: `(organization_id, archived_at)`).
- `training_sessions (team_season_id, starts_at)`, `matches (team_season_id, starts_at)`.
- `athlete_team_assignments (team_season_id) where ends_on is null`.
- `team_staff (user_id, team_season_id) where ends_on is null` — the hottest RLS lookup.
- `athletes using gin (search_text gin_trgm_ops)`; `drills` same.
- `match_events (match_id) where voided_at is null`.

## 8. Statistics definitions

Statistics are computed **only from matches with `stats_status = 'verified'` and `tracking_level = 'full'`**. Matches with partial tracking are excluded from rates (they may still count goals if `tracking_level = 'basic'`, flagged in the UI). Every percentage is displayed with its numerator and denominator (e.g. *42% (21/50)*), and shows "—" when the denominator is 0.

| Metric | Formula |
|--------|---------|
| Games played | count of `match_roster` rows for verified matches |
| Goals | own `shot` with outcome `goal` by athlete |
| Shots (attempts) | all own `shot` rows by athlete (goal + saved + missed + post + blocked) |
| Shots on target | goal + saved |
| Shooting % | goals / shots |
| On-target % | (goal + saved) / shots |
| Assists | goals where `secondary_athlete_id` = athlete |
| Steals / Turnovers | count by actor |
| Blocks | opponent shots with `blocked_by_athlete_id` = athlete |
| Exclusions (committed) | own `exclusion` with actor = athlete |
| Exclusions earned | opponent `exclusion` with `secondary_athlete_id` = athlete |
| Penalties earned | opponent `penalty_foul` with `secondary_athlete_id` = athlete |
| Penalty conversion | penalty goals / penalty shots |
| **Team** goals per period | own goals grouped by `period` |
| Man-up conversion | own goals with situation `man_up` / man-up opportunities, where opportunities = opponent `exclusion` events (each exclusion = one 6v5) |
| Man-down efficiency | 1 − (opponent goals with situation `man_down`-for-us / own exclusions) |
| Counterattack goals | own goals with situation `counterattack` |
| **GK** shots faced (on target) | opponent shots with outcome goal or saved while athlete is `goalkeeper_athlete_id` |
| Saves | opponent shots outcome `saved` with GK = athlete |
| Goals conceded | opponent goals with GK = athlete |
| Save % | saves / (saves + goals conceded) — penalties shown separately and also excluded from the "open play" save % |
| Penalty saves | opponent penalty shots outcome `saved` with GK = athlete |
| Attendance rate | (present + late) / (present + late + absent + excused) |
| Attendance rate (adjusted) | (present + late) / (present + late + absent) — excused excluded |

Edge cases to agree with coaches: double exclusions, exclusions in the last seconds of a period, goals scored the instant an excluded player returns (recorder sets `situation` explicitly), shoot-out shots (excluded from regular stats), own goals (stored as opponent goal, no shooter).

## 9. Privacy, retention & data lifecycle

| Data | Who can see | Retention (proposal — club/DPO to confirm) |
|------|-------------|--------------------------------------------|
| Athlete core profile | Staff of athlete's current/past teams, club admins | While member + 5 years, then anonymise (keep stats rows with athlete replaced by an anonymous id) |
| Contacts, guardians | Head coach, club admin (assistants: phone only for emergency — confirm) | Deleted 1 year after leaving |
| Coaching notes | Staff (per visibility flag) | 2 years after leaving |
| Photos | Staff; athlete/guardian (P4) | Deleted on leaving or on consent withdrawal |
| Consents | Club admin | Duration of membership + statutory period |
| Match events / stats | Staff; athlete own stats (P4) | Kept (anonymised after athlete retention ends) |
| Audit log | Club admin, super admin | 2 years |

- GDPR erasure is an admin RPC (`app.erase_athlete`) that deletes restricted rows, removes storage files and replaces personal fields with placeholders, logged in the audit log.
- Export of personal data (subject access request) via an admin action producing JSON/CSV.
- Synthetic seed data only in non-production environments; production never seeded with demo data.
