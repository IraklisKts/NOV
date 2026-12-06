-- Training improvements: focus areas, rating, copy week.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(10);

insert into auth.users (instance_id, id, aud, role, email) values
  ('00000000-0000-0000-0000-000000000000', 'bb100000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'tp.head@example.test'),
  ('00000000-0000-0000-0000-000000000000', 'bb100000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'tp.other@example.test');
insert into organizations (id, name, short_name, slug) values ('ab100000-0000-4000-8000-000000000001', 'Tp', 'T', 'test-tp');
insert into departments (id, organization_id, name) values ('ab100000-0000-4000-8000-000000000002', 'ab100000-0000-4000-8000-000000000001', 'WP');
insert into organization_members (organization_id, user_id, role) values
  ('ab100000-0000-4000-8000-000000000001', 'bb100000-0000-4000-8000-000000000002', 'member'),
  ('ab100000-0000-4000-8000-000000000001', 'bb100000-0000-4000-8000-000000000003', 'member');
insert into seasons (id, organization_id, name, starts_on, ends_on, status) values
  ('ab100000-0000-4000-8000-000000000003', 'ab100000-0000-4000-8000-000000000001', 's', '2026-09-01', '2027-06-30', 'active');
insert into age_groups (id, organization_id, code, name_el, name_en, gender_scope) values
  ('ab100000-0000-4000-8000-000000000004', 'ab100000-0000-4000-8000-000000000001', 'G', 'Γ', 'G', 'female');
insert into teams (id, organization_id, department_id, name, short_name, gender, age_group_id) values
  ('ab100000-0000-4000-8000-000000000005', 'ab100000-0000-4000-8000-000000000001', 'ab100000-0000-4000-8000-000000000002', 'T1', 'T1', 'female', 'ab100000-0000-4000-8000-000000000004');
insert into team_seasons (id, team_id, season_id, organization_id) values
  ('ab100000-0000-4000-8000-000000000006', 'ab100000-0000-4000-8000-000000000005', 'ab100000-0000-4000-8000-000000000003', 'ab100000-0000-4000-8000-000000000001');
insert into team_staff (team_season_id, user_id, role, starts_on) values
  ('ab100000-0000-4000-8000-000000000006', 'bb100000-0000-4000-8000-000000000002', 'head_coach', '2026-09-01');

-- Week of Monday 2026-10-19 (DST ends on 2026-10-25, so the copy crosses the change)
insert into training_sessions (id, organization_id, team_season_id, starts_at, ends_at, title, focus, intensity) values
  ('ab100000-0000-4000-8000-000000000010', 'ab100000-0000-4000-8000-000000000001', 'ab100000-0000-4000-8000-000000000006',
   '2026-10-20 18:00 Europe/Athens', '2026-10-20 20:00 Europe/Athens', 'Τρίτη', '{swimming,tactics}', 4),
  ('ab100000-0000-4000-8000-000000000011', 'ab100000-0000-4000-8000-000000000001', 'ab100000-0000-4000-8000-000000000006',
   '2026-10-22 18:00 Europe/Athens', '2026-10-22 20:00 Europe/Athens', 'Πέμπτη', '{}', null);
update training_sessions set status = 'cancelled' where id = 'ab100000-0000-4000-8000-000000000011';
insert into session_blocks (session_id, position, title, minutes) values
  ('ab100000-0000-4000-8000-000000000010', 0, 'Ζέσταμα', 15),
  ('ab100000-0000-4000-8000-000000000010', 1, 'Τακτική', 45);

select throws_ok($$ update training_sessions set focus = '{dancing}' where id = 'ab100000-0000-4000-8000-000000000010' $$,
  '23514', null, 'unknown focus areas are rejected');
select lives_ok($$ update training_sessions set intensity = 10 where id = 'ab100000-0000-4000-8000-000000000010' $$,
  'session effort goes up to 10');
select throws_ok($$ update training_sessions set intensity = 11 where id = 'ab100000-0000-4000-8000-000000000010' $$,
  '23514', null, 'session effort above 10 is rejected');
update training_sessions set intensity = 4 where id = 'ab100000-0000-4000-8000-000000000010';

select set_config('request.jwt.claims', '{"sub":"bb100000-0000-4000-8000-000000000003","role":"authenticated"}', true);
set local role authenticated;
select throws_ok($$ select copy_training_week('ab100000-0000-4000-8000-000000000006', '2026-10-19', '2026-10-26') $$,
  '42501', null, 'non-staff cannot copy a week');
reset role;

select set_config('request.jwt.claims', '{"sub":"bb100000-0000-4000-8000-000000000002","role":"authenticated"}', true);
set local role authenticated;
select throws_ok($$ select copy_training_week('ab100000-0000-4000-8000-000000000006', '2026-10-20', '2026-10-27') $$,
  '22023', null, 'weeks must start on Monday');
select is(copy_training_week('ab100000-0000-4000-8000-000000000006', '2026-10-19', '2026-10-26'), 1,
  'copies the non-cancelled sessions of the week');
select is((select to_char(starts_at at time zone 'Europe/Athens', 'YYYY-MM-DD HH24:MI') from training_sessions
            where team_season_id = 'ab100000-0000-4000-8000-000000000006' and starts_at > '2026-10-26'),
  '2026-10-27 18:00', 'keeps the local time across the DST change');
select is((select count(*) from session_blocks b join training_sessions s on s.id = b.session_id where s.starts_at > '2026-10-26'),
  2::bigint, 'plan blocks are copied');
select is((select focus from training_sessions where starts_at > '2026-10-26'), '{swimming,tactics}'::text[],
  'focus and intensity are copied');
select lives_ok($$ update training_sessions set rating = 4 where id = 'ab100000-0000-4000-8000-000000000010' $$,
  'head coach rates a session');
reset role;

select * from finish();
rollback;
