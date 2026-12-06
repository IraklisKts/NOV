-- Periodisation: zones, groups, targets, weekly plan — validation and access.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(16);

insert into auth.users (instance_id, id, aud, role, email) values
  ('00000000-0000-0000-0000-000000000000', 'bd000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'pz.head@example.test'),
  ('00000000-0000-0000-0000-000000000000', 'bd000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'pz.asst@example.test'),
  ('00000000-0000-0000-0000-000000000000', 'bd000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 'pz.other@example.test');
insert into organizations (id, name, short_name, slug) values
  ('ad000000-0000-4000-8000-000000000001', 'Pz', 'P', 'test-pz'),
  ('ad000000-0000-4000-8000-000000000011', 'Other', 'O', 'test-pz-other');
insert into departments (id, organization_id, name) values ('ad000000-0000-4000-8000-000000000002', 'ad000000-0000-4000-8000-000000000001', 'WP');
insert into organization_members (organization_id, user_id, role) values
  ('ad000000-0000-4000-8000-000000000001', 'bd000000-0000-4000-8000-000000000002', 'member'),
  ('ad000000-0000-4000-8000-000000000001', 'bd000000-0000-4000-8000-000000000003', 'member'),
  ('ad000000-0000-4000-8000-000000000001', 'bd000000-0000-4000-8000-000000000004', 'member');
insert into seasons (id, organization_id, name, starts_on, ends_on, status) values
  ('ad000000-0000-4000-8000-000000000003', 'ad000000-0000-4000-8000-000000000001', 's', current_date - 30, current_date + 300, 'active');
insert into age_groups (id, organization_id, code, name_el, name_en, gender_scope) values
  ('ad000000-0000-4000-8000-000000000004', 'ad000000-0000-4000-8000-000000000001', 'G', 'Γ', 'G', 'female'),
  ('ad000000-0000-4000-8000-000000000014', 'ad000000-0000-4000-8000-000000000011', 'X', 'Χ', 'X', 'female');
insert into teams (id, organization_id, department_id, name, short_name, gender, age_group_id) values
  ('ad000000-0000-4000-8000-000000000005', 'ad000000-0000-4000-8000-000000000001', 'ad000000-0000-4000-8000-000000000002', 'T1', 'T1', 'female', 'ad000000-0000-4000-8000-000000000004');
insert into team_seasons (id, team_id, season_id, organization_id) values
  ('ad000000-0000-4000-8000-000000000006', 'ad000000-0000-4000-8000-000000000005', 'ad000000-0000-4000-8000-000000000003', 'ad000000-0000-4000-8000-000000000001');
insert into team_staff (team_season_id, user_id, role) values
  ('ad000000-0000-4000-8000-000000000006', 'bd000000-0000-4000-8000-000000000002', 'head_coach'),
  ('ad000000-0000-4000-8000-000000000006', 'bd000000-0000-4000-8000-000000000003', 'assistant_coach');
insert into athletes (id, organization_id, first_name, last_name, date_of_birth, position) values
  ('ad000000-0000-4000-8000-000000000021', 'ad000000-0000-4000-8000-000000000001', 'Α', 'Α', '2011-01-01', 'utility'),
  ('ad000000-0000-4000-8000-000000000022', 'ad000000-0000-4000-8000-000000000001', 'Β', 'Β', '2011-01-01', 'utility');
insert into athlete_team_assignments (athlete_id, team_season_id, starts_on) values
  ('ad000000-0000-4000-8000-000000000021', 'ad000000-0000-4000-8000-000000000006', current_date - 10);

-- Zones are seeded for every new organisation
select is((select count(*)::int from training_zones where organization_id = 'ad000000-0000-4000-8000-000000000001'), 5, 'new organisation gets 5 zones');

-- ---- head coach
select set_config('request.jwt.claims', '{"sub":"bd000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
set local role authenticated;

select lives_ok($$ insert into season_targets (id, team_season_id, age_group_id, title, priority, starts_on, ends_on)
  values ('ad000000-0000-4000-8000-000000000031', 'ad000000-0000-4000-8000-000000000006', 'ad000000-0000-4000-8000-000000000004', 'Πρωτάθλημα', 'A', '2027-03-12', '2027-03-14') $$,
  'head coach adds a target');
select throws_ok($$ insert into season_targets (team_season_id, title, starts_on, ends_on)
  values ('ad000000-0000-4000-8000-000000000006', 'x', '2027-03-14', '2027-03-12') $$, '23514', null, 'target cannot end before it starts');
select throws_ok($$ insert into season_targets (team_season_id, age_group_id, title, starts_on, ends_on)
  values ('ad000000-0000-4000-8000-000000000006', 'ad000000-0000-4000-8000-000000000014', 'x', '2027-03-12', '2027-03-12') $$, '23514', null, 'track from another organisation is refused');

select lives_ok($$ insert into training_weeks (team_season_id, age_group_id, week_start, phase, load, z1, z2, z3, z4, z5, swim_long, swim_short, technique, tactics, games)
  values ('ad000000-0000-4000-8000-000000000006', 'ad000000-0000-4000-8000-000000000004', '2027-03-08', 'taper', 4, 35, 30, 15, 15, 5, 10, 15, 15, 30, 30) $$,
  'head coach plans a week');
select throws_ok($$ insert into training_weeks (team_season_id, week_start, phase, load, z1, z2, z3, z4, z5, swim_long, swim_short, technique, tactics, games)
  values ('ad000000-0000-4000-8000-000000000006', '2027-03-09', 'taper', 4, 35, 30, 15, 15, 5, 10, 15, 15, 30, 30) $$, '23514', null, 'weeks start on Monday');
select throws_ok($$ insert into training_weeks (team_season_id, week_start, phase, load, z1, z2, z3, z4, z5, swim_long, swim_short, technique, tactics, games)
  values ('ad000000-0000-4000-8000-000000000006', '2027-03-15', 'taper', 4, 35, 30, 15, 15, 10, 10, 15, 15, 30, 30) $$, '23514', null, 'zone split must add up to 100');
select throws_ok($$ insert into training_weeks (team_season_id, age_group_id, week_start, phase, load, z1, z2, z3, z4, z5, swim_long, swim_short, technique, tactics, games)
  values ('ad000000-0000-4000-8000-000000000006', 'ad000000-0000-4000-8000-000000000004', '2027-03-08', 'taper', 4, 35, 30, 15, 15, 5, 10, 15, 15, 30, 30) $$, '23505', null, 'one plan row per week and track');

select lives_ok($$ insert into training_groups (id, team_season_id, kind, name) values
  ('ad000000-0000-4000-8000-000000000041', 'ad000000-0000-4000-8000-000000000006', 'level', 'Α'),
  ('ad000000-0000-4000-8000-000000000042', 'ad000000-0000-4000-8000-000000000006', 'level', 'Β') $$, 'head coach creates groups');
select lives_ok($$ insert into training_group_members (group_id, athlete_id) values ('ad000000-0000-4000-8000-000000000041', 'ad000000-0000-4000-8000-000000000021') $$,
  'rostered athlete joins a group');
select throws_ok($$ insert into training_group_members (group_id, athlete_id) values ('ad000000-0000-4000-8000-000000000042', 'ad000000-0000-4000-8000-000000000021') $$,
  '23505', null, 'one level group per athlete');
select throws_ok($$ insert into training_group_members (group_id, athlete_id) values ('ad000000-0000-4000-8000-000000000041', 'ad000000-0000-4000-8000-000000000022') $$,
  '23514', null, 'athletes not on the roster cannot join');

-- ---- assistant coach: reads the plan, manages groups, cannot change targets
select set_config('request.jwt.claims', '{"sub":"bd000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select is((select count(*)::int from training_weeks), 1, 'assistant reads the weekly plan');
select is_empty($$ update season_targets set title = 'x' returning id $$, 'assistant cannot edit targets');

-- ---- member without a role on the team
select set_config('request.jwt.claims', '{"sub":"bd000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
select is_empty($$ select id from season_targets $$, 'other members do not see targets');
select is_empty($$ select group_id from training_group_members $$, 'other members do not see groups');

select * from finish();
rollback;
