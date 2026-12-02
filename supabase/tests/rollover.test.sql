-- Season rollover: admin only, copies staff/roster, keeps history.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(8);

insert into auth.users (instance_id, id, aud, role, email) values
  ('00000000-0000-0000-0000-000000000000', 'b3000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'ro.admin@example.test'),
  ('00000000-0000-0000-0000-000000000000', 'b3000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'ro.head@example.test');
insert into organizations (id, name, short_name, slug) values ('a3000000-0000-4000-8000-000000000001', 'Ro', 'R', 'test-ro');
insert into departments (id, organization_id, name) values ('a3000000-0000-4000-8000-000000000002', 'a3000000-0000-4000-8000-000000000001', 'WP');
insert into organization_members (organization_id, user_id, role) values
  ('a3000000-0000-4000-8000-000000000001', 'b3000000-0000-4000-8000-000000000001', 'club_admin'),
  ('a3000000-0000-4000-8000-000000000001', 'b3000000-0000-4000-8000-000000000002', 'member');
insert into seasons (id, organization_id, name, starts_on, ends_on, status) values
  ('a3000000-0000-4000-8000-000000000003', 'a3000000-0000-4000-8000-000000000001', '2026-27', '2026-09-01', '2027-06-30', 'active'),
  ('a3000000-0000-4000-8000-000000000004', 'a3000000-0000-4000-8000-000000000001', '2027-28', '2027-09-01', '2028-06-30', 'planned');
insert into age_groups (id, organization_id, code, name_el, name_en, gender_scope) values
  ('a3000000-0000-4000-8000-000000000005', 'a3000000-0000-4000-8000-000000000001', 'G', 'Γ', 'G', 'female');
insert into teams (id, organization_id, department_id, name, short_name, gender, age_group_id) values
  ('a3000000-0000-4000-8000-000000000006', 'a3000000-0000-4000-8000-000000000001', 'a3000000-0000-4000-8000-000000000002', 'T', 'T', 'female', 'a3000000-0000-4000-8000-000000000005');
insert into team_seasons (id, team_id, season_id, organization_id) values
  ('a3000000-0000-4000-8000-000000000007', 'a3000000-0000-4000-8000-000000000006', 'a3000000-0000-4000-8000-000000000003', 'a3000000-0000-4000-8000-000000000001');
insert into team_staff (team_season_id, user_id, role, starts_on) values
  ('a3000000-0000-4000-8000-000000000007', 'b3000000-0000-4000-8000-000000000002', 'head_coach', '2026-09-01');
insert into athletes (id, organization_id, first_name, last_name, date_of_birth, position, status) values
  ('c3000000-0000-4000-8000-000000000001', 'a3000000-0000-4000-8000-000000000001', 'Α', 'Α', '2010-01-01', 'wing', 'active'),
  ('c3000000-0000-4000-8000-000000000002', 'a3000000-0000-4000-8000-000000000001', 'Β', 'Β', '2010-01-01', 'wing', 'left_club');
insert into athlete_team_assignments (athlete_id, team_season_id, cap_number, starts_on) values
  ('c3000000-0000-4000-8000-000000000001', 'a3000000-0000-4000-8000-000000000007', 5, '2026-09-01'),
  ('c3000000-0000-4000-8000-000000000002', 'a3000000-0000-4000-8000-000000000007', 6, '2026-09-01');

select set_config('request.jwt.claims', '{"sub":"b3000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$ select rollover_team_season('a3000000-0000-4000-8000-000000000007', 'a3000000-0000-4000-8000-000000000004') $$,
  '42501', null, 'head coach cannot roll over');
reset role;

select set_config('request.jwt.claims', '{"sub":"b3000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select is(
  (rollover_team_season('a3000000-0000-4000-8000-000000000007', 'a3000000-0000-4000-8000-000000000004')) - 'team_season_id',
  '{"staff": 1, "roster": 1}'::jsonb, 'admin rolls over: one coach and one athlete (left-club athlete skipped)');
reset role;

select is(
  (select count(*) from team_seasons where team_id = 'a3000000-0000-4000-8000-000000000006'), 2::bigint, 'a second team season exists');
select is(
  (select starts_on from athlete_team_assignments a join team_seasons ts on ts.id = a.team_season_id
    where ts.season_id = 'a3000000-0000-4000-8000-000000000004'), '2027-09-01'::date, 'new assignment starts with the new season');
select is(
  (select cap_number from athlete_team_assignments a join team_seasons ts on ts.id = a.team_season_id
    where ts.season_id = 'a3000000-0000-4000-8000-000000000004'), 5::smallint, 'cap number is carried over');
select is(
  (select ends_on from athlete_team_assignments where athlete_id = 'c3000000-0000-4000-8000-000000000001' and team_season_id = 'a3000000-0000-4000-8000-000000000007'),
  '2027-06-30'::date, 'old assignment is closed at the old season end (history kept)');
select is(
  (select ends_on from athlete_team_assignments where athlete_id = 'c3000000-0000-4000-8000-000000000002'),
  null, 'athlete who left keeps her old record untouched');

select set_config('request.jwt.claims', '{"sub":"b3000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select throws_ok(
  $$ select rollover_team_season('a3000000-0000-4000-8000-000000000007', 'a3000000-0000-4000-8000-000000000004') $$,
  '23505', null, 'cannot roll the same team into the same season twice');
reset role;

select * from finish();
rollback;
