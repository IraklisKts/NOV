-- =============================================================================
-- RLS & business-rule tests. Self-contained fixtures inside a rolled-back
-- transaction. Run with: npm run test:db
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(46);

-- ----------------------------------------------------------------- fixtures
insert into auth.users (instance_id, id, aud, role, email) values
  ('00000000-0000-0000-0000-000000000000', 'b0000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'admin.a@example.test'),
  ('00000000-0000-0000-0000-000000000000', 'b0000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'head.t1@example.test'),
  ('00000000-0000-0000-0000-000000000000', 'b0000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'asst.t1@example.test'),
  ('00000000-0000-0000-0000-000000000000', 'b0000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 'head.t2@example.test'),
  ('00000000-0000-0000-0000-000000000000', 'b0000000-0000-4000-8000-000000000005', 'authenticated', 'authenticated', 'user.b@example.test'),
  ('00000000-0000-0000-0000-000000000000', 'b0000000-0000-4000-8000-000000000006', 'authenticated', 'authenticated', 'former@example.test'),
  ('00000000-0000-0000-0000-000000000000', 'b0000000-0000-4000-8000-000000000007', 'authenticated', 'authenticated', 'nobody@example.test');

insert into organizations (id, name, short_name, slug) values
  ('a0000000-0000-4000-8000-000000000001', 'Org A', 'A', 'test-org-a'),
  ('a0000000-0000-4000-8000-000000000002', 'Org B', 'B', 'test-org-b');
insert into departments (id, organization_id, name) values
  ('a0000000-0000-4000-8000-000000000011', 'a0000000-0000-4000-8000-000000000001', 'WP A'),
  ('a0000000-0000-4000-8000-000000000012', 'a0000000-0000-4000-8000-000000000002', 'WP B');
insert into organization_members (organization_id, user_id, role) values
  ('a0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'club_admin'),
  ('a0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000002', 'member'),
  ('a0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000003', 'member'),
  ('a0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000004', 'member'),
  ('a0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000006', 'member'),
  ('a0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000005', 'member');
insert into seasons (id, organization_id, name, starts_on, ends_on, status) values
  ('a0000000-0000-4000-8000-000000000021', 'a0000000-0000-4000-8000-000000000001', 'cur', current_date - 100, current_date + 200, 'active'),
  ('a0000000-0000-4000-8000-000000000022', 'a0000000-0000-4000-8000-000000000001', 'old', current_date - 500, current_date - 150, 'archived'),
  ('a0000000-0000-4000-8000-000000000023', 'a0000000-0000-4000-8000-000000000002', 'cur', current_date - 100, current_date + 200, 'active');
insert into age_groups (id, organization_id, code, name_el, name_en, gender_scope) values
  ('a0000000-0000-4000-8000-000000000031', 'a0000000-0000-4000-8000-000000000001', 'G1', 'Ομάδα 1', 'Group 1', 'female'),
  ('a0000000-0000-4000-8000-000000000032', 'a0000000-0000-4000-8000-000000000002', 'G1', 'Ομάδα 1', 'Group 1', 'female');
insert into teams (id, organization_id, department_id, name, short_name, gender, age_group_id) values
  ('a0000000-0000-4000-8000-000000000041', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000011', 'Team 1', 'T1', 'female', 'a0000000-0000-4000-8000-000000000031'),
  ('a0000000-0000-4000-8000-000000000042', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000011', 'Team 2', 'T2', 'female', 'a0000000-0000-4000-8000-000000000031'),
  ('a0000000-0000-4000-8000-000000000043', 'a0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000012', 'Team B', 'TB', 'female', 'a0000000-0000-4000-8000-000000000032');
insert into team_seasons (id, team_id, season_id, organization_id) values
  ('a0000000-0000-4000-8000-000000000051', 'a0000000-0000-4000-8000-000000000041', 'a0000000-0000-4000-8000-000000000021', 'a0000000-0000-4000-8000-000000000001'),
  ('a0000000-0000-4000-8000-000000000052', 'a0000000-0000-4000-8000-000000000042', 'a0000000-0000-4000-8000-000000000021', 'a0000000-0000-4000-8000-000000000001'),
  ('a0000000-0000-4000-8000-000000000053', 'a0000000-0000-4000-8000-000000000041', 'a0000000-0000-4000-8000-000000000022', 'a0000000-0000-4000-8000-000000000001'),
  ('a0000000-0000-4000-8000-000000000054', 'a0000000-0000-4000-8000-000000000043', 'a0000000-0000-4000-8000-000000000023', 'a0000000-0000-4000-8000-000000000002');
insert into team_staff (team_season_id, user_id, role, organization_id) values
  ('a0000000-0000-4000-8000-000000000051', 'b0000000-0000-4000-8000-000000000002', 'head_coach', 'a0000000-0000-4000-8000-000000000001'),
  ('a0000000-0000-4000-8000-000000000051', 'b0000000-0000-4000-8000-000000000003', 'assistant_coach', 'a0000000-0000-4000-8000-000000000001'),
  ('a0000000-0000-4000-8000-000000000052', 'b0000000-0000-4000-8000-000000000004', 'head_coach', 'a0000000-0000-4000-8000-000000000001'),
  ('a0000000-0000-4000-8000-000000000053', 'b0000000-0000-4000-8000-000000000006', 'head_coach', 'a0000000-0000-4000-8000-000000000001'),
  ('a0000000-0000-4000-8000-000000000054', 'b0000000-0000-4000-8000-000000000005', 'head_coach', 'a0000000-0000-4000-8000-000000000002');

insert into athletes (id, organization_id, first_name, last_name, date_of_birth, position) values
  ('c0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'Άννα', 'Ένα', '2010-01-01', 'driver'),
  ('c0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', 'Βάσω', 'Δύο', '2010-01-01', 'wing'),
  ('c0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000001', 'Γιώτα', 'Παλιά', '2008-01-01', 'wing'),
  ('c0000000-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-000000000002', 'Δέσποινα', 'Άλλη', '2010-01-01', 'wing');
insert into athlete_team_assignments (athlete_id, team_season_id, starts_on, organization_id) values
  ('c0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000051', current_date - 100, 'a0000000-0000-4000-8000-000000000001'),
  ('c0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000052', current_date - 100, 'a0000000-0000-4000-8000-000000000001'),
  ('c0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000053', current_date - 500, 'a0000000-0000-4000-8000-000000000001'),
  ('c0000000-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-000000000054', current_date - 100, 'a0000000-0000-4000-8000-000000000002');

-- 8 more T1 athletes for match-plan tests (c..11 and c..12 are goalkeepers)
insert into athletes (id, organization_id, first_name, last_name, date_of_birth, position)
select ('c0000000-0000-4000-8000-0000000000' || (10 + g))::uuid, 'a0000000-0000-4000-8000-000000000001',
       'Παίκτρια', g::text, '2010-06-01', case when g <= 2 then 'goalkeeper'::playing_position else 'driver' end
from generate_series(1, 8) g;
insert into athlete_team_assignments (athlete_id, team_season_id, starts_on, organization_id)
select ('c0000000-0000-4000-8000-0000000000' || (10 + g))::uuid, 'a0000000-0000-4000-8000-000000000051', current_date - 100, 'a0000000-0000-4000-8000-000000000001'
from generate_series(1, 8) g;

insert into training_sessions (id, team_season_id, starts_at, ends_at, organization_id) values
  ('d0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000051', now() - interval '2 days', now() - interval '2 days' + interval '2 hours', 'a0000000-0000-4000-8000-000000000001'),
  ('d0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000052', now() - interval '2 days', now() - interval '2 days' + interval '2 hours', 'a0000000-0000-4000-8000-000000000001');

insert into competitions (id, organization_id, season_id, name, level, gender, roster_min, roster_max, periods, period_seconds,
                          overtime_rule, cap_number_min, cap_number_max, goalkeeper_caps) values
  ('e0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000021',
   'Test league', 'youth', 'female', 7, 13, 4, 420, 'none', 1, 15, '{1,13}');
insert into opponents (id, organization_id, club_name) values
  ('e0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', 'Opp');
insert into matches (id, organization_id, team_season_id, opponent_id, competition_id, starts_at, is_home) values
  ('e0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000051',
   'e0000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000001', now() + interval '5 days', true);

-- ------------------------------------------------------------ schema checks
select is(
  (select count(*) from pg_tables where schemaname = 'public' and not rowsecurity),
  0::bigint, 'every public table has RLS enabled');

-- ------------------------------------------------------- anonymous / nobody
set local role anon;
select is((select count(*) from athletes), 0::bigint, 'anon sees no athletes');
reset role;

select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000007","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*) from organizations), 0::bigint, 'user without membership sees no organisation');
select is((select count(*) from athletes), 0::bigint, 'user without membership sees no athletes');
reset role;

-- --------------------------------------------------------- head coach T1
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
set local role authenticated;
select ok(exists (select 1 from athletes where id = 'c0000000-0000-4000-8000-000000000001'), 'head T1 sees own athlete');
select ok(not exists (select 1 from athletes where id = 'c0000000-0000-4000-8000-000000000002'), 'head T1 does not see T2 athlete');
select ok(not exists (select 1 from athletes where id = 'c0000000-0000-4000-8000-000000000004'), 'head T1 does not see other-org athlete');
select ok(not exists (select 1 from athletes where id = 'c0000000-0000-4000-8000-000000000003'), 'head T1 does not see athlete only in an old season she did not coach');
select is((select count(*) from training_sessions where id = 'd0000000-0000-4000-8000-000000000002'), 0::bigint, 'head T1 does not see T2 sessions');
select results_eq(
  $$ with u as (update athletes set first_name = 'Άννα-Μαρία' where id = 'c0000000-0000-4000-8000-000000000001' returning 1) select count(*)::int from u $$,
  $$ values (1) $$, 'head T1 can edit own athlete');
select results_eq(
  $$ with u as (update athletes set first_name = 'X' where id = 'c0000000-0000-4000-8000-000000000002' returning 1) select count(*)::int from u $$,
  $$ values (0) $$, 'head T1 cannot edit T2 athlete');
select throws_ok(
  $$ update athletes set archived_at = now() where id = 'c0000000-0000-4000-8000-000000000001' $$,
  '42501', null, 'head coach cannot archive athletes');
select throws_ok(
  $$ insert into athletes (organization_id, first_name, last_name, date_of_birth, position)
     values ('a0000000-0000-4000-8000-000000000001', 'X', 'Y', '2010-01-01', 'wing') $$,
  '42501', null, 'head coach cannot insert athletes directly (must use RPC)');
select lives_ok(
  $$ select create_athlete_with_assignment('a0000000-0000-4000-8000-000000000051', 'Νέα', 'Αθλήτρια', '2011-02-02', 'wing', 20::smallint) $$,
  'head T1 creates athlete on own team via RPC');
select ok(exists (select 1 from athletes where first_name = 'Νέα'), 'created athlete is visible to head T1');
select throws_ok(
  $$ select create_athlete_with_assignment('a0000000-0000-4000-8000-000000000052', 'Άλλη', 'Ομάδα', '2011-02-02', 'wing') $$,
  '42501', null, 'head T1 cannot create athlete on T2');
select throws_ok(
  $$ insert into training_sessions (team_season_id, starts_at, ends_at, organization_id)
     values ('a0000000-0000-4000-8000-000000000052', now(), now() + interval '1 hour', 'a0000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'head T1 cannot create sessions for T2');
select throws_ok(
  $$ insert into training_attendance (session_id, athlete_id, status, organization_id, team_season_id)
     values ('d0000000-0000-4000-8000-000000000002', 'c0000000-0000-4000-8000-000000000002', 'present', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000052') $$,
  '42501', null, 'head T1 cannot record attendance for T2');
select is((select count(*) from audit_log), 0::bigint, 'coaches cannot read the audit log');
select is((select count(*) from organization_members), 5::bigint, 'members see memberships of their organisation only');
reset role;

-- -------------------------------------------------------- assistant T1
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
set local role authenticated;
select ok(exists (select 1 from athletes where id = 'c0000000-0000-4000-8000-000000000001'), 'assistant T1 sees team athlete');
select results_eq(
  $$ with u as (update athletes set first_name = 'X' where id = 'c0000000-0000-4000-8000-000000000001' returning 1) select count(*)::int from u $$,
  $$ values (0) $$, 'assistant cannot edit athlete records');
select throws_ok(
  $$ select create_athlete_with_assignment('a0000000-0000-4000-8000-000000000051', 'Χ', 'Ψ', '2011-02-02', 'wing') $$,
  '42501', null, 'assistant cannot create athletes');
select lives_ok(
  $$ insert into training_attendance (session_id, athlete_id, status, organization_id, team_season_id)
     values ('d0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001', 'late', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000051') $$,
  'assistant records attendance for own team');
select throws_ok(
  $$ insert into training_attendance (session_id, athlete_id, status, organization_id, team_season_id)
     values ('d0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000002', 'present', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000051') $$,
  '23514', null, 'attendance only for athletes on the roster');
select is(
  (select recorded_by from training_attendance where session_id = 'd0000000-0000-4000-8000-000000000001' and athlete_id = 'c0000000-0000-4000-8000-000000000001'),
  'b0000000-0000-4000-8000-000000000003'::uuid, 'recorded_by is set from the session user');
select lives_ok(
  $$ select create_training_series('a0000000-0000-4000-8000-000000000051', array[1,3]::smallint[], current_date, current_date + 13, '18:00', '20:00') $$,
  'assistant creates a recurring series');
select is(
  (select count(*) from training_sessions where series_id is not null and team_season_id = 'a0000000-0000-4000-8000-000000000051'),
  4::bigint, 'two weekdays over two weeks = 4 sessions');
select is(
  (select count(distinct to_char(starts_at at time zone 'Europe/Athens', 'HH24:MI')) from training_sessions where series_id is not null),
  1::bigint, 'series sessions keep the same local start time');
-- Match plan: assistant saves a draft but cannot finalise
select lives_ok(
  $$ select save_match_plan('e0000000-0000-4000-8000-000000000003', 'notes', 'opp',
       '[{"athlete_id":"c0000000-0000-4000-8000-000000000011","cap_number":1,"is_starter":true,"is_goalkeeper":true},
         {"athlete_id":"c0000000-0000-4000-8000-000000000012","cap_number":13,"is_starter":false,"is_goalkeeper":true},
         {"athlete_id":"c0000000-0000-4000-8000-000000000013","cap_number":2,"is_starter":true},
         {"athlete_id":"c0000000-0000-4000-8000-000000000014","cap_number":3,"is_starter":true},
         {"athlete_id":"c0000000-0000-4000-8000-000000000015","cap_number":4,"is_starter":true},
         {"athlete_id":"c0000000-0000-4000-8000-000000000016","cap_number":5,"is_starter":true},
         {"athlete_id":"c0000000-0000-4000-8000-000000000017","cap_number":6,"is_starter":true},
         {"athlete_id":"c0000000-0000-4000-8000-000000000018","cap_number":7,"is_starter":false}]'::jsonb) $$,
  'assistant saves a draft match plan');
select throws_ok(
  $$ select finalize_match_plan((select id from match_plans where match_id = 'e0000000-0000-4000-8000-000000000003')) $$,
  '42501', null, 'assistant cannot finalise a match plan');
reset role;

-- -------------------------------------------------- head T1: preparation rules
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
set local role authenticated;
select is(
  (select jsonb_array_length(validate_match_plan(id) -> 'errors') from match_plans where match_id = 'e0000000-0000-4000-8000-000000000003'),
  1, 'only 5 field starters → one error');
select is(
  (select validate_match_plan(id) -> 'errors' -> 0 ->> 'code' from match_plans where match_id = 'e0000000-0000-4000-8000-000000000003'),
  'starting_field_players_count', 'error explains the starting seven rule');
update match_plan_players set is_starter = true where athlete_id = 'c0000000-0000-4000-8000-000000000018';
select is(
  (select (finalize_match_plan(id) ->> 'finalized')::boolean from match_plans where match_id = 'e0000000-0000-4000-8000-000000000003'),
  true, 'valid plan (1 GK + 6 field starters, reserve GK) is finalised');
select throws_ok(
  $$ select save_match_plan('e0000000-0000-4000-8000-000000000003', 'x', 'y', '[]'::jsonb) $$,
  '42501', null, 'a final plan cannot be overwritten');
select lives_ok(
  $$ select reopen_match_plan((select id from match_plans where match_id = 'e0000000-0000-4000-8000-000000000003')) $$,
  'head coach reopens the plan as draft');
reset role;

-- Competition rules drive validation (no hardcoded roster size)
update competitions set roster_min = 7, roster_max = 7, cap_number_max = 10 where id = 'e0000000-0000-4000-8000-000000000001';
select ok(
  (select validate_match_plan(id) -> 'errors' @> '[{"code":"roster_too_large"}]' from match_plans where match_id = 'e0000000-0000-4000-8000-000000000003'),
  'lowering roster_max in the competition changes validation');
select ok(
  (select validate_match_plan(id) -> 'errors' @> '[{"code":"cap_out_of_range"}]' from match_plans where match_id = 'e0000000-0000-4000-8000-000000000003'),
  'cap range comes from the competition');

-- ------------------------------------------------ former coach (archived season)
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000006","role":"authenticated"}', true);
set local role authenticated;
select ok(exists (select 1 from athletes where id = 'c0000000-0000-4000-8000-000000000003'), 'former coach keeps read access to past season athletes');
select ok(not exists (select 1 from athletes where id = 'c0000000-0000-4000-8000-000000000001'), 'former coach does not see current-season athletes');
select throws_ok(
  $$ insert into training_sessions (team_season_id, starts_at, ends_at, organization_id)
     values ('a0000000-0000-4000-8000-000000000053', now(), now() + interval '1 hour', 'a0000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'archived season is read-only for coaches');
reset role;

-- ------------------------------------------------------------- other org
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*) from athletes where organization_id = 'a0000000-0000-4000-8000-000000000001'), 0::bigint, 'other organisation sees no athletes of org A');
select is((select count(*) from organizations), 1::bigint, 'other organisation sees only itself');
reset role;

-- ------------------------------------------------------------- club admin
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select is((select count(*) from athletes where organization_id = 'a0000000-0000-4000-8000-000000000001'), 12::bigint, 'club admin sees all org athletes (3 + 8 fixtures + 1 created)');
select lives_ok(
  $$ update athletes set archived_at = now() where id = 'c0000000-0000-4000-8000-000000000002' $$,
  'club admin archives an athlete');
select ok((select count(*) from audit_log) > 0, 'club admin reads the audit log');
reset role;

select * from finish();
rollback;
