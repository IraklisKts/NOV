-- Per-athlete RPE on attendance.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(5);

insert into auth.users (instance_id, id, aud, role, email) values
  ('00000000-0000-0000-0000-000000000000', 'bb300000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'rpe.head@example.test'),
  ('00000000-0000-0000-0000-000000000000', 'bb300000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'rpe.other@example.test');
insert into organizations (id, name, short_name, slug) values ('ab300000-0000-4000-8000-000000000001', 'Tp', 'T', 'test-rpe');
insert into departments (id, organization_id, name) values ('ab300000-0000-4000-8000-000000000002', 'ab300000-0000-4000-8000-000000000001', 'WP');
insert into organization_members (organization_id, user_id, role) values
  ('ab300000-0000-4000-8000-000000000001', 'bb300000-0000-4000-8000-000000000002', 'member'),
  ('ab300000-0000-4000-8000-000000000001', 'bb300000-0000-4000-8000-000000000003', 'member');
insert into seasons (id, organization_id, name, starts_on, ends_on, status) values
  ('ab300000-0000-4000-8000-000000000003', 'ab300000-0000-4000-8000-000000000001', 's', '2026-09-01', '2027-06-30', 'active');
insert into age_groups (id, organization_id, code, name_el, name_en, gender_scope) values
  ('ab300000-0000-4000-8000-000000000004', 'ab300000-0000-4000-8000-000000000001', 'G', 'Γ', 'G', 'female');
insert into teams (id, organization_id, department_id, name, short_name, gender, age_group_id) values
  ('ab300000-0000-4000-8000-000000000005', 'ab300000-0000-4000-8000-000000000001', 'ab300000-0000-4000-8000-000000000002', 'T1', 'T1', 'female', 'ab300000-0000-4000-8000-000000000004');
insert into team_seasons (id, team_id, season_id, organization_id) values
  ('ab300000-0000-4000-8000-000000000006', 'ab300000-0000-4000-8000-000000000005', 'ab300000-0000-4000-8000-000000000003', 'ab300000-0000-4000-8000-000000000001');
insert into team_staff (team_season_id, user_id, role, starts_on) values
  ('ab300000-0000-4000-8000-000000000006', 'bb300000-0000-4000-8000-000000000002', 'head_coach', '2026-09-01');

-- Week of Monday 2026-10-19 (DST ends on 2026-10-25, so the copy crosses the change)
insert into training_sessions (id, organization_id, team_season_id, starts_at, ends_at, title, focus, intensity) values
  ('ab300000-0000-4000-8000-000000000010', 'ab300000-0000-4000-8000-000000000001', 'ab300000-0000-4000-8000-000000000006',
   '2026-10-20 18:00 Europe/Athens', '2026-10-20 20:00 Europe/Athens', 'Τρίτη', '{swimming,tactics}', 4),
  ('ab300000-0000-4000-8000-000000000011', 'ab300000-0000-4000-8000-000000000001', 'ab300000-0000-4000-8000-000000000006',
   '2026-10-22 18:00 Europe/Athens', '2026-10-22 20:00 Europe/Athens', 'Πέμπτη', '{}', null);
insert into athletes (id, organization_id, first_name, last_name, date_of_birth, position) values
  ('ab300000-0000-4000-8000-000000000020', 'ab300000-0000-4000-8000-000000000001', 'Α', 'Β', '2011-01-01', 'utility'),
  ('ab300000-0000-4000-8000-000000000021', 'ab300000-0000-4000-8000-000000000001', 'Γ', 'Δ', '2011-01-01', 'utility');
insert into athlete_team_assignments (athlete_id, team_season_id, starts_on) values
  ('ab300000-0000-4000-8000-000000000020', 'ab300000-0000-4000-8000-000000000006', '2026-09-01'),
  ('ab300000-0000-4000-8000-000000000021', 'ab300000-0000-4000-8000-000000000006', '2026-09-01');

select set_config('request.jwt.claims', '{"sub":"bb300000-0000-4000-8000-000000000002","role":"authenticated"}', true);
set local role authenticated;
insert into training_attendance (session_id, athlete_id, status) values
  ('ab300000-0000-4000-8000-000000000010', 'ab300000-0000-4000-8000-000000000020', 'present'),
  ('ab300000-0000-4000-8000-000000000010', 'ab300000-0000-4000-8000-000000000021', 'absent');

select lives_ok($$ update training_attendance set rpe = 7 where athlete_id = 'ab300000-0000-4000-8000-000000000020' $$,
  'the head coach records an athlete''s RPE');
select is((select rpe from training_attendance where athlete_id = 'ab300000-0000-4000-8000-000000000020'), 7::smallint, 'RPE is stored');
select throws_ok($$ update training_attendance set rpe = 11 where athlete_id = 'ab300000-0000-4000-8000-000000000020' $$,
  '23514', null, 'RPE above 10 is rejected');
select throws_ok($$ update training_attendance set rpe = 5 where athlete_id = 'ab300000-0000-4000-8000-000000000021' $$,
  '23514', null, 'absent athletes get no RPE');

select set_config('request.jwt.claims', '{"sub":"bb300000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select is((select count(*)::int from training_attendance where rpe is not null), 0, 'other members do not see RPE rows');

select * from finish();
rollback;
