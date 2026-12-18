-- Moving athletes between team seasons and adding several at once.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(10);

insert into auth.users (instance_id, id, aud, role, email) values
  ('00000000-0000-0000-0000-000000000000', 'bb500000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'moves.head@example.test'),
  ('00000000-0000-0000-0000-000000000000', 'bb500000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'moves.assistant@example.test');
insert into organizations (id, name, short_name, slug) values ('ab500000-0000-4000-8000-000000000001', 'Tm', 'T', 'test-moves');
insert into departments (id, organization_id, name) values ('ab500000-0000-4000-8000-000000000002', 'ab500000-0000-4000-8000-000000000001', 'WP');
insert into organization_members (organization_id, user_id, role) values
  ('ab500000-0000-4000-8000-000000000001', 'bb500000-0000-4000-8000-000000000002', 'member'),
  ('ab500000-0000-4000-8000-000000000001', 'bb500000-0000-4000-8000-000000000003', 'member');
insert into seasons (id, organization_id, name, starts_on, ends_on, status) values
  ('ab500000-0000-4000-8000-000000000003', 'ab500000-0000-4000-8000-000000000001', 's', '2026-09-01', '2027-06-30', 'active');
insert into age_groups (id, organization_id, code, name_el, name_en, gender_scope) values
  ('ab500000-0000-4000-8000-000000000004', 'ab500000-0000-4000-8000-000000000001', 'G', 'Γ', 'G', 'female');
insert into teams (id, organization_id, department_id, name, short_name, gender, age_group_id) values
  ('ab500000-0000-4000-8000-000000000005', 'ab500000-0000-4000-8000-000000000001', 'ab500000-0000-4000-8000-000000000002', 'A', 'A', 'female', 'ab500000-0000-4000-8000-000000000004'),
  ('ab500000-0000-4000-8000-000000000015', 'ab500000-0000-4000-8000-000000000001', 'ab500000-0000-4000-8000-000000000002', 'B', 'B', 'female', 'ab500000-0000-4000-8000-000000000004'),
  ('ab500000-0000-4000-8000-000000000025', 'ab500000-0000-4000-8000-000000000001', 'ab500000-0000-4000-8000-000000000002', 'C', 'C', 'female', 'ab500000-0000-4000-8000-000000000004');
insert into team_seasons (id, team_id, season_id, organization_id) values
  ('ab500000-0000-4000-8000-000000000006', 'ab500000-0000-4000-8000-000000000005', 'ab500000-0000-4000-8000-000000000003', 'ab500000-0000-4000-8000-000000000001'),
  ('ab500000-0000-4000-8000-000000000016', 'ab500000-0000-4000-8000-000000000015', 'ab500000-0000-4000-8000-000000000003', 'ab500000-0000-4000-8000-000000000001'),
  ('ab500000-0000-4000-8000-000000000026', 'ab500000-0000-4000-8000-000000000025', 'ab500000-0000-4000-8000-000000000003', 'ab500000-0000-4000-8000-000000000001');
-- head coach of A and B (not C); assistant coach of A only
insert into team_staff (team_season_id, user_id, role, starts_on) values
  ('ab500000-0000-4000-8000-000000000006', 'bb500000-0000-4000-8000-000000000002', 'head_coach', '2026-09-01'),
  ('ab500000-0000-4000-8000-000000000016', 'bb500000-0000-4000-8000-000000000002', 'head_coach', '2026-09-01'),
  ('ab500000-0000-4000-8000-000000000006', 'bb500000-0000-4000-8000-000000000003', 'assistant_coach', '2026-09-01');
insert into athletes (id, organization_id, first_name, last_name, date_of_birth, position) values
  ('ab500000-0000-4000-8000-000000000020', 'ab500000-0000-4000-8000-000000000001', 'Α', 'Β', '2010-01-01', 'utility'),
  ('ab500000-0000-4000-8000-000000000021', 'ab500000-0000-4000-8000-000000000001', 'Γ', 'Δ', '2011-01-01', 'goalkeeper');
insert into athlete_team_assignments (id, athlete_id, team_season_id, starts_on, cap_number, roster_role) values
  ('ab500000-0000-4000-8000-000000000030', 'ab500000-0000-4000-8000-000000000020', 'ab500000-0000-4000-8000-000000000006', '2026-09-01', 7, 'regular'),
  ('ab500000-0000-4000-8000-000000000031', 'ab500000-0000-4000-8000-000000000021', 'ab500000-0000-4000-8000-000000000006', '2026-09-01', 1, 'regular');

select set_config('request.jwt.claims', '{"sub":"bb500000-0000-4000-8000-000000000002","role":"authenticated"}', true);
set local role authenticated;

-- add several athletes to B; they stay in A
select is(add_athletes_to_team_season('ab500000-0000-4000-8000-000000000016',
  array['ab500000-0000-4000-8000-000000000020', 'ab500000-0000-4000-8000-000000000021']::uuid[]), 2,
  'two athletes are added to the second team');
select is((select count(*)::int from athlete_team_assignments where athlete_id = 'ab500000-0000-4000-8000-000000000020' and ends_on is null), 2,
  'an athlete can be in two teams at once');
select is(add_athletes_to_team_season('ab500000-0000-4000-8000-000000000016', array['ab500000-0000-4000-8000-000000000020']::uuid[]), 0,
  'adding again changes nothing');
select throws_ok($$ insert into athlete_team_assignments (athlete_id, team_season_id) values
  ('ab500000-0000-4000-8000-000000000020', 'ab500000-0000-4000-8000-000000000016') $$, '23505', null,
  'one open assignment per athlete per team');

-- move from A to C is not allowed (head coach does not manage C): nothing changes
select throws_ok($$ select move_athletes(array['ab500000-0000-4000-8000-000000000031']::uuid[], 'ab500000-0000-4000-8000-000000000026', '2026-12-19') $$,
  '42501', null, 'moving into a team the coach does not manage is refused');
select is((select ends_on from athlete_team_assignments where id = 'ab500000-0000-4000-8000-000000000031'), null::date,
  'a refused move leaves the original assignment open');

-- remove athlete 21 from B, then move her from A to B: role and cap are kept, history stays
delete from athlete_team_assignments where athlete_id = 'ab500000-0000-4000-8000-000000000021' and team_season_id = 'ab500000-0000-4000-8000-000000000016';
select is(move_athletes(array['ab500000-0000-4000-8000-000000000031']::uuid[], 'ab500000-0000-4000-8000-000000000016', '2026-12-19'), 1,
  'the head coach moves an athlete between her teams');
select results_eq(
  $$ select team_season_id::text, starts_on::text, coalesce(ends_on::text, '-'), cap_number from athlete_team_assignments
     where athlete_id = 'ab500000-0000-4000-8000-000000000021' order by starts_on $$,
  $$ values ('ab500000-0000-4000-8000-000000000006', '2026-09-01', '2026-12-18', 1::smallint),
            ('ab500000-0000-4000-8000-000000000016', '2026-12-19', '-', 1::smallint) $$,
  'the old team ends the day before, the new one starts on the move date with the same cap');

-- the assistant coach (A only) cannot move anyone into B
select set_config('request.jwt.claims', '{"sub":"bb500000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select throws_ok($$ select move_athletes(array['ab500000-0000-4000-8000-000000000030']::uuid[], 'ab500000-0000-4000-8000-000000000016', '2026-12-19') $$,
  '42501', null, 'an assistant coach cannot move athletes');

-- mixed request as the head coach: one movable (B → A) and one not (C is not hers) → nothing moves
reset role;
insert into athlete_team_assignments (id, athlete_id, team_season_id, starts_on) values
  ('ab500000-0000-4000-8000-000000000032', 'ab500000-0000-4000-8000-000000000021', 'ab500000-0000-4000-8000-000000000026', '2026-09-01');
-- she can see C (analyst) but not manage it
insert into team_staff (team_season_id, user_id, role, starts_on) values
  ('ab500000-0000-4000-8000-000000000026', 'bb500000-0000-4000-8000-000000000002', 'analyst', '2026-09-01');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"bb500000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select throws_ok($$ select move_athletes(array['ab500000-0000-4000-8000-000000000032',
    (select id::text from athlete_team_assignments where athlete_id = 'ab500000-0000-4000-8000-000000000020'
       and team_season_id = 'ab500000-0000-4000-8000-000000000016' and ends_on is null)]::uuid[],
  'ab500000-0000-4000-8000-000000000006', '2026-12-20') $$,
  '42501', null, 'a move with any athlete the coach may not move is refused as a whole');

select * from finish();
rollback;
