-- Ergometric tests: catalogue, sessions, results, access.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(11);

insert into auth.users (instance_id, id, aud, role, email) values
  ('00000000-0000-0000-0000-000000000000', 'ba000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'er.head@example.test'),
  ('00000000-0000-0000-0000-000000000000', 'ba000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'er.asst@example.test'),
  ('00000000-0000-0000-0000-000000000000', 'ba000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 'er.head2@example.test');
insert into organizations (id, name, short_name, slug) values ('aa000000-0000-4000-8000-000000000001', 'Er', 'E', 'test-er');
insert into departments (id, organization_id, name) values ('aa000000-0000-4000-8000-000000000002', 'aa000000-0000-4000-8000-000000000001', 'WP');
insert into organization_members (organization_id, user_id, role) values
  ('aa000000-0000-4000-8000-000000000001', 'ba000000-0000-4000-8000-000000000002', 'member'),
  ('aa000000-0000-4000-8000-000000000001', 'ba000000-0000-4000-8000-000000000003', 'member'),
  ('aa000000-0000-4000-8000-000000000001', 'ba000000-0000-4000-8000-000000000004', 'member');
insert into seasons (id, organization_id, name, starts_on, ends_on, status) values
  ('aa000000-0000-4000-8000-000000000003', 'aa000000-0000-4000-8000-000000000001', 's', current_date - 30, current_date + 300, 'active');
insert into age_groups (id, organization_id, code, name_el, name_en, gender_scope) values
  ('aa000000-0000-4000-8000-000000000004', 'aa000000-0000-4000-8000-000000000001', 'G', 'Γ', 'G', 'female');
insert into teams (id, organization_id, department_id, name, short_name, gender, age_group_id) values
  ('aa000000-0000-4000-8000-000000000005', 'aa000000-0000-4000-8000-000000000001', 'aa000000-0000-4000-8000-000000000002', 'T1', 'T1', 'female', 'aa000000-0000-4000-8000-000000000004'),
  ('aa000000-0000-4000-8000-000000000015', 'aa000000-0000-4000-8000-000000000001', 'aa000000-0000-4000-8000-000000000002', 'T2', 'T2', 'female', 'aa000000-0000-4000-8000-000000000004');
insert into team_seasons (id, team_id, season_id, organization_id) values
  ('aa000000-0000-4000-8000-000000000006', 'aa000000-0000-4000-8000-000000000005', 'aa000000-0000-4000-8000-000000000003', 'aa000000-0000-4000-8000-000000000001'),
  ('aa000000-0000-4000-8000-000000000016', 'aa000000-0000-4000-8000-000000000015', 'aa000000-0000-4000-8000-000000000003', 'aa000000-0000-4000-8000-000000000001');
insert into team_staff (team_season_id, user_id, role) values
  ('aa000000-0000-4000-8000-000000000006', 'ba000000-0000-4000-8000-000000000002', 'head_coach'),
  ('aa000000-0000-4000-8000-000000000006', 'ba000000-0000-4000-8000-000000000003', 'assistant_coach'),
  ('aa000000-0000-4000-8000-000000000016', 'ba000000-0000-4000-8000-000000000004', 'head_coach');
insert into athletes (id, organization_id, first_name, last_name, date_of_birth, position) values
  ('ca000000-0000-4000-8000-000000000001', 'aa000000-0000-4000-8000-000000000001', 'Α', 'Α', '2010-01-01', 'wing'),
  ('ca000000-0000-4000-8000-000000000002', 'aa000000-0000-4000-8000-000000000001', 'Β', 'Β', '2010-01-01', 'wing');
insert into athlete_team_assignments (athlete_id, team_season_id, starts_on) values
  ('ca000000-0000-4000-8000-000000000001', 'aa000000-0000-4000-8000-000000000006', current_date - 30),
  ('ca000000-0000-4000-8000-000000000002', 'aa000000-0000-4000-8000-000000000016', current_date - 30);

select is((select count(*) from ergo_tests where organization_id = 'aa000000-0000-4000-8000-000000000001'), 12::bigint,
  'new organisations get the default (performance-only) test catalogue');

select set_config('request.jwt.claims', '{"sub":"ba000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
set local role authenticated;
select lives_ok($$ select create_ergo_session('aa000000-0000-4000-8000-000000000006', current_date, 'Τεστ', null,
  (select array_agg(id order by sort_order) from ergo_tests where code in ('swim_50_free', 'water_jump'))) $$,
  'assistant coach creates a testing day with two tests');
select lives_ok($$ insert into ergo_results (session_id, test_id, athlete_id, value)
  select s.id, t.id, 'ca000000-0000-4000-8000-000000000001', 33.45 from ergo_sessions s, ergo_tests t where t.code = 'swim_50_free' $$,
  'assistant records a result');
select lives_ok($$ insert into ergo_results (session_id, test_id, athlete_id, value)
  select s.id, t.id, 'ca000000-0000-4000-8000-000000000001', 32.9 from ergo_sessions s, ergo_tests t where t.code = 'swim_50_free'
  on conflict (session_id, test_id, athlete_id) do update set value = excluded.value $$, 'correcting the value updates it');
select is((select value from ergo_results), 32.900::numeric, 'one value per athlete × test × session');
select throws_ok($$ insert into ergo_results (session_id, test_id, athlete_id, value)
  select s.id, t.id, 'ca000000-0000-4000-8000-000000000001', 10 from ergo_sessions s, ergo_tests t where t.code = 'cmj' $$,
  '23514', null, 'only tests chosen for the session can be recorded');
select throws_ok($$ insert into ergo_results (session_id, test_id, athlete_id, value)
  select s.id, t.id, 'ca000000-0000-4000-8000-000000000002', 30 from ergo_sessions s, ergo_tests t where t.code = 'swim_50_free' $$,
  '23514', null, 'athletes of another team cannot be recorded');
select throws_ok($$ insert into ergo_tests (organization_id, code, name_el, name_en, category, unit, better)
  values ('aa000000-0000-4000-8000-000000000001', 'x', 'x', 'x', 'other', 's', 'lower') $$,
  '42501', null, 'assistants cannot change the catalogue');
reset role;

select set_config('request.jwt.claims', '{"sub":"ba000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
set local role authenticated;
select lives_ok($$ insert into ergo_tests (organization_id, code, name_el, name_en, category, unit, better)
  values ('aa000000-0000-4000-8000-000000000001', 'sprint_15', 'Σπριντ 15μ', 'Sprint 15 m', 'swimming', 's', 'lower') $$,
  'head coach adds a custom test');
reset role;

select set_config('request.jwt.claims', '{"sub":"ba000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*) from ergo_results), 0::bigint, 'coach of another team cannot see the results');
select is((select count(*) from ergo_sessions), 0::bigint, 'nor the testing days');
reset role;

select * from finish();
rollback;
