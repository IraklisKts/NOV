-- Swum sets of a session: metres, limits, access.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(11);

insert into auth.users (instance_id, id, aud, role, email) values
  ('00000000-0000-0000-0000-000000000000', 'bb600000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'swim.head@example.test'),
  ('00000000-0000-0000-0000-000000000000', 'bb600000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'swim.analyst@example.test'),
  ('00000000-0000-0000-0000-000000000000', 'bb600000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 'swim.other@example.test');
insert into organizations (id, name, short_name, slug) values ('ab600000-0000-4000-8000-000000000001', 'Ts', 'T', 'test-swim');
insert into departments (id, organization_id, name) values ('ab600000-0000-4000-8000-000000000002', 'ab600000-0000-4000-8000-000000000001', 'WP');
insert into organization_members (organization_id, user_id, role) values
  ('ab600000-0000-4000-8000-000000000001', 'bb600000-0000-4000-8000-000000000002', 'member'),
  ('ab600000-0000-4000-8000-000000000001', 'bb600000-0000-4000-8000-000000000003', 'member'),
  ('ab600000-0000-4000-8000-000000000001', 'bb600000-0000-4000-8000-000000000004', 'member');
insert into seasons (id, organization_id, name, starts_on, ends_on, status) values
  ('ab600000-0000-4000-8000-000000000003', 'ab600000-0000-4000-8000-000000000001', 's', '2026-09-01', '2027-06-30', 'active');
insert into age_groups (id, organization_id, code, name_el, name_en, gender_scope) values
  ('ab600000-0000-4000-8000-000000000004', 'ab600000-0000-4000-8000-000000000001', 'G', 'Γ', 'G', 'female');
insert into teams (id, organization_id, department_id, name, short_name, gender, age_group_id) values
  ('ab600000-0000-4000-8000-000000000005', 'ab600000-0000-4000-8000-000000000001', 'ab600000-0000-4000-8000-000000000002', 'T1', 'T1', 'female', 'ab600000-0000-4000-8000-000000000004');
insert into team_seasons (id, team_id, season_id, organization_id) values
  ('ab600000-0000-4000-8000-000000000006', 'ab600000-0000-4000-8000-000000000005', 'ab600000-0000-4000-8000-000000000003', 'ab600000-0000-4000-8000-000000000001');
insert into team_staff (team_season_id, user_id, role, starts_on) values
  ('ab600000-0000-4000-8000-000000000006', 'bb600000-0000-4000-8000-000000000002', 'head_coach', '2026-09-01'),
  ('ab600000-0000-4000-8000-000000000006', 'bb600000-0000-4000-8000-000000000003', 'analyst', '2026-09-01');
insert into training_sessions (id, organization_id, team_season_id, starts_at, ends_at, title) values
  ('ab600000-0000-4000-8000-000000000010', 'ab600000-0000-4000-8000-000000000001', 'ab600000-0000-4000-8000-000000000006',
   '2026-10-20 18:00 Europe/Athens', '2026-10-20 19:45 Europe/Athens', 'Τρίτη');

-- ---- head coach
select set_config('request.jwt.claims', '{"sub":"bb600000-0000-4000-8000-000000000002","role":"authenticated"}', true);
set local role authenticated;
select is(save_session_swim_sets('ab600000-0000-4000-8000-000000000010',
  '[{"rounds":3,"reps":4,"distance":100,"zone":"Z3","variant":"free"},{"reps":8,"distance":20,"zone":"","variant":"legs"}]'), 1360,
  'total metres = rounds × reps × distance, summed over the sets');
select results_eq(
  $$ select position::int, rounds::int, metres, zone, team_season_id::text from session_swim_sets order by position $$,
  $$ values (0, 3, 1200, 'Z3', 'ab600000-0000-4000-8000-000000000006'), (1, 1, 160, null, 'ab600000-0000-4000-8000-000000000006') $$,
  'order, default round, empty zone and the team season of the session are stored');
select is(save_session_swim_sets('ab600000-0000-4000-8000-000000000010', '[{"reps":10,"distance":40,"zone":"Z4"}]'), 400,
  'saving again replaces the previous sets');
select throws_ok($$ select save_session_swim_sets('ab600000-0000-4000-8000-000000000010', '[{"reps":0,"distance":40}]') $$, '23514', null, 'zero repetitions are refused');
select throws_ok($$ select save_session_swim_sets('ab600000-0000-4000-8000-000000000010', '[{"reps":4,"distance":40,"zone":"Z9"}]') $$, '23514', null, 'unknown zones are refused');
select is((select sum(metres)::int from session_swim_sets), 400, 'a refused save leaves the previous sets untouched');

-- ---- analyst: reads, does not write
select set_config('request.jwt.claims', '{"sub":"bb600000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select is((select count(*)::int from session_swim_sets), 1, 'staff of the team season read the sets');
select throws_ok($$ select save_session_swim_sets('ab600000-0000-4000-8000-000000000010', '[]') $$, '42501', null, 'an analyst cannot record sets');
select throws_ok($$ insert into session_swim_sets (session_id, position, reps, distance) values ('ab600000-0000-4000-8000-000000000010', 5, 1, 100) $$, '42501', null,
  'nor insert them directly');

-- ---- member without a role on the team
select set_config('request.jwt.claims', '{"sub":"bb600000-0000-4000-8000-000000000004","role":"authenticated"}', true);
select is((select count(*)::int from session_swim_sets), 0, 'other members see nothing');

reset role;
delete from training_sessions where id = 'ab600000-0000-4000-8000-000000000010';
select is((select count(*)::int from session_swim_sets where session_id = 'ab600000-0000-4000-8000-000000000010'), 0, 'sets are deleted with their session');

select * from finish();
rollback;
