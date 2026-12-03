# 04 — Roles, Permissions & RLS Design

## 1. Role model

Roles are **scoped**, not global. One person can hold several (e.g. head coach of Korasides *and* assistant coach of another team later).

**Pilot:** the roles in use are SUPER_ADMIN (developer, synthetic account), CLUB_ADMIN (one person, to be designated by the club), HEAD_COACH (Isidora, Korasides) and ASSISTANT_COACH (her assistants). ANALYST exists in the schema and policies but has no pilot users. ATHLETE and PARENT_GUARDIAN are out of scope until Phase 4: no accounts, no policies granting them access are created before then.

| Role | Stored in | Scope |
|------|-----------|-------|
| SUPER_ADMIN | `platform_admins` | Whole platform (all organisations) |
| CLUB_ADMIN | `organization_members.role = 'club_admin'` | One organisation (its water polo department) |
| HEAD_COACH | `team_staff.role = 'head_coach'` | One team season |
| ASSISTANT_COACH | `team_staff.role = 'assistant_coach'` | One team season |
| ANALYST | `team_staff.role = 'analyst'` | One team season (or several) |
| ATHLETE | `athletes.profile_id = auth.uid()` | Herself |
| PARENT_GUARDIAN | `guardians.profile_id` + `athlete_guardians` | Linked athletes (minors) |

Every staff user is also an `organization_members` row with role `member`, which gives read access to organisation-wide resources (drill library, shared tactics, opponents, venues).

**Department-level role:** NOV has only one department now, so CLUB_ADMIN is enough. If the club later has several sports, add a `department_members` table — the RLS helpers below are designed so this is a local change.

**Historical access (confirmed):** staff keep **read-only** access to team seasons they worked on after their assignment ends or the season is archived. Write access requires an active assignment on a non-archived season.

## 2. Permissions matrix

Legend: **C** create · **R** read · **U** update · **D** delete/archive · — no access · *(own)* only their own · *(team)* only assigned team seasons · *(lim)* limited fields.

| Resource | SUPER_ADMIN | CLUB_ADMIN | HEAD_COACH | ASSISTANT_COACH | ANALYST | ATHLETE (P4) | PARENT (P4) |
|----------|:-----------:|:----------:|:----------:|:---------------:|:-------:|:------------:|:-----------:|
| Organisations | CRUD | R U (own org) | R | R | R | R (lim) | R (lim) |
| Users / invitations | CRUD | CRUD (org) | R (team staff) | R (team staff) | R (team staff) | — | — |
| Seasons, age groups, venues | CRUD | CRUD | R | R | R | R | R |
| Teams & team seasons | CRUD | CRUD | R U (team: details only) | R (team) | R (team) | R (own teams) | R (child's teams) |
| Team staff assignment | CRUD | CRUD | R (team) | R (team) | R (team) | — | — |
| Athletes — core profile | CRUD | CRUD | C R U (team) ¹ | R (team) | R (team) | R (own) | R (child) |
| Athlete roster assignments | CRUD | CRUD | C R U D (team) | R (team) | R (team) | R (own) | R (child) |
| Athlete contacts **(restricted, deferred)** | CRUD | CRUD | R U (team) | R (team, phone + emergency only) ² | — | R U (own) | R U (child) |
| Guardians & consents **(restricted, deferred)** | CRUD | CRUD | R (team) | — | — | R (own) | R U (own child) |
| Per-athlete coaching notes **(restricted, deferred)** | R | R | C R U D (team) | C R (team, `staff` visibility) | R (team, `staff` visibility) | — | — |
| Athlete photos *(off until approved)* | CRUD | CRUD | C R U (team) | R (team) | R (team) | R (own) | R (child) |
| CSV import athletes | ✓ | ✓ | — ³ | — | — | — | — |
| CSV export athletes | ✓ | ✓ | ✓ (team, no restricted fields) | — | — | — | — |
| Training sessions | CRUD | CRUD | CRUD (team) | C R U (team) | R (team) | R (own teams, no notes) | R (child's teams) |
| Attendance | CRUD | CRUD | CRUD (team) | C R U (team) | R (team) | R (own) | R (child) |
| Session notes | R | R | CRUD (team) | C R (team) | R (team) | — | — |
| Training plans / templates | CRUD | CRUD | CRUD (own + shared) | C R U (own), R shared | R | — | — |
| Drill library | CRUD | CRUD | C R U (own), R all | C R U (own), R all | R | — | — |
| Tactics & folders | CRUD | CRUD | CRUD (own; team-shared) | C R U (own), R team | R team | R (shared to athletes, P4) | — |
| Matches (schedule & result) | CRUD | CRUD | CRUD (team) | R U (team: result) | R U (team: result) | R (own teams) | R (child's teams) |
| Match plans / lineups **(P1)** | CRUD | R | C R U D + finalise (team) | C R U (team, drafts) | R (team) | R (final lineup only, after publish) | — |
| Match events (live) | CRUD | R | C R + void (team) | C R + void (team) | C R + void (team) | — | — |
| Match finalisation (verify) | ✓ | ✓ | ✓ (team) | — | ✓ (team) | — | — |
| Opponents & players | CRUD | CRUD | C R U (org) | C R U (org) | C R U (org) | — | — |
| Opponent reports | CRUD | R | CRUD | C R U | C R U | — | — |
| Ergometric test catalogue | CRUD | C R U (archive) | C R U (archive) | R | R | — | — |
| Ergometric targets (per age group) | CRUD | CRUD | CRUD | R | R | — | — |
| Calendar feed link (own) | C R D | C R D | C R D | C R D | C R D | — | — |
| Ergometric testing days & results | CRUD | CRUD | CRUD (team) | C R U (team) | R (team) | — | — |
| Statistics & analytics | R | R (org) | R (team + history) | R (team) | R (team) | R (own, when published) | R (child, when published) |
| Reports export | ✓ | ✓ | ✓ (team) | ✓ (team, attendance) | ✓ (team) | — | — |
| Announcements | CRUD | CRUD | CRUD (team targets) | R | R | R (targeted) | R (targeted) |
| Audit log | R | R (org) | — | — | — | — | — |

¹ **Confirmed:** head coaches create athletes and add them to their own team season (insert is allowed when the creator coaches a team season in that organisation; the athlete must then be assigned in the same transaction via RPC `create_athlete_with_assignment`). Archiving an athlete is CLUB_ADMIN / SUPER_ADMIN only.
² **Confirmed:** assistant coaches see only phone and emergency contact. Contact data is not collected in the pilot; when it is, this is implemented as a restricted view exposing only those columns.
³ Import is admin-only at first because it creates many records in one go; can be opened to head coaches later.

## 3. RLS implementation pattern

### 3.1 Helper functions (schema `app`, `security definer`, `stable`, `set search_path = ''`)

```sql
-- Is the current user a platform super admin?
app.is_super_admin() returns boolean

-- Is the current user a club admin of this organisation?
app.is_org_admin(org_id uuid) returns boolean

-- Is the current user an active member of this organisation?
app.is_org_member(org_id uuid) returns boolean

-- Staff roles the current user holds on a team season (active, or historical read)
app.staff_roles(team_season_id uuid) returns staff_role[]

-- Convenience predicates used by policies
app.can_view_team_season(ts_id uuid)   -- super admin, org admin, any staff role (incl. historical)
app.can_manage_team_season(ts_id uuid) -- super admin, org admin, active head coach
app.can_coach_team_season(ts_id uuid)  -- + active assistant coach
app.can_record_team_season(ts_id uuid) -- + active analyst (match events)

-- Athlete visibility: athlete is/was on a team season the user can view, or user is that athlete/guardian
app.can_view_athlete(athlete_id uuid)
app.can_manage_athlete(athlete_id uuid)
```

Why `security definer` helpers: policies that query other RLS-protected tables can recurse or become slow; a definer function reads membership tables directly. Each function is `stable` so PostgreSQL can cache its result within a statement, and policies wrap `auth.uid()` as `(select auth.uid())` per Supabase performance guidance.

### 3.2 Example policies

```sql
alter table training_sessions enable row level security;

create policy "view sessions of accessible team seasons"
  on training_sessions for select to authenticated
  using ( app.can_view_team_season(team_season_id) );

create policy "coaches create sessions"
  on training_sessions for insert to authenticated
  with check ( app.can_coach_team_season(team_season_id) );

create policy "coaches update sessions"
  on training_sessions for update to authenticated
  using ( app.can_coach_team_season(team_season_id) )
  with check ( app.can_coach_team_season(team_season_id) );

-- No DELETE policy: sessions are cancelled (status), not deleted. Head coach "delete" = cancel.
```

```sql
-- Restricted table: contacts
create policy "contacts visible to head coach and admins"
  on athlete_contacts for select to authenticated
  using ( app.can_manage_athlete(athlete_id) or app.is_own_athlete(athlete_id) );
```

```sql
-- Append-only match events: insert + select only; voiding via RPC
create policy "recorders insert events"
  on match_events for insert to authenticated
  with check ( app.can_record_match(match_id) and recorded_by = (select auth.uid()) );
-- no update/delete policies; app.void_match_event(id, reason) is security definer and re-checks permission
```

### 3.2a MFA for admin rights (implemented, currently switched OFF)

Since 2026-12-05 this is controlled by `platform_settings.require_admin_mfa` (default `false` during the synthetic-data pilot). When the switch is on, the rules below apply; when off, admin rights do not depend on `aal`. The switch has no update policy, so it can only be changed with SQL / the service role.

`app.is_org_admin()` and `app.is_super_admin()` return true only when the JWT has `aal = aal2` (password + verified TOTP). At `aal1` a club admin keeps only ordinary member/staff rights, so every admin policy and RPC is protected without extra checks. The app redirects any user holding an admin role to `/auth/mfa` (enrol or verify) until the session is `aal2`. Tested in `supabase/tests/mfa.test.sql` and `tests/e2e/admin-mfa.spec.ts`.

### 3.3 Rules

1. RLS **enabled on every table** in `public`; CI fails if a table lacks it (query `pg_tables` where `rowsecurity = false`).
2. Default deny: no policy = no access. Separate policies per command (`select`, `insert`, `update`, `delete`).
3. `with check` always mirrors `using` for updates so rows can't be moved to another team season/org.
4. `organization_id` cannot be changed after insert (trigger).
5. Storage policies use the same helpers, parsing `organization_id` / entity id from the object path.
6. RPC functions are `security invoker` unless they must bypass RLS for a specific checked reason (void event, erase athlete, write audit log); every `security definer` function re-checks permissions explicitly and is listed in an ADR.
7. **pgTAP tests per table:** for each role fixture (super admin, club admin, head coach of team X, assistant of team X, analyst, coach of team Y, athlete, parent, anonymous) assert what they can select/insert/update/delete. Cross-team and cross-org leakage tests are mandatory.
8. Frontend hides actions the user can't perform (using a `usePermissions()` hook fed by the same role data), but this is UX only.

## 4. Admin-only operations through the service role

Only these server-side actions use the service-role key, each behind an explicit `is_org_admin` check in the server action and an audit-log entry:

- Invite user (Auth Admin API `inviteUserByEmail`).
- Suspend / re-activate a user's auth account.
- GDPR erase athlete (removes storage files).

The service-role client lives in `src/lib/supabase/admin.ts` with `import "server-only"` and an ESLint `no-restricted-imports` rule so only `features/*/server/admin-actions.ts` can import it.
