-- Tactical board: save frames atomically, visibility, ownership.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(8);

insert into auth.users (instance_id, id, aud, role, email) values
  ('00000000-0000-0000-0000-000000000000', 'b7000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'tc.head@example.test'),
  ('00000000-0000-0000-0000-000000000000', 'b7000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'tc.asst@example.test'),
  ('00000000-0000-0000-0000-000000000000', 'b7000000-0000-4000-8000-000000000005', 'authenticated', 'authenticated', 'tc.other@example.test');
insert into organizations (id, name, short_name, slug) values
  ('a7000000-0000-4000-8000-000000000001', 'Tc', 'T', 'test-tc'),
  ('a7000000-0000-4000-8000-000000000009', 'Other', 'O', 'test-tc-other');
insert into departments (id, organization_id, name) values ('a7000000-0000-4000-8000-000000000002', 'a7000000-0000-4000-8000-000000000001', 'WP');
insert into organization_members (organization_id, user_id, role) values
  ('a7000000-0000-4000-8000-000000000001', 'b7000000-0000-4000-8000-000000000002', 'member'),
  ('a7000000-0000-4000-8000-000000000001', 'b7000000-0000-4000-8000-000000000003', 'member'),
  ('a7000000-0000-4000-8000-000000000009', 'b7000000-0000-4000-8000-000000000005', 'member');
insert into seasons (id, organization_id, name, starts_on, ends_on, status) values
  ('a7000000-0000-4000-8000-000000000003', 'a7000000-0000-4000-8000-000000000001', 's', current_date - 10, current_date + 300, 'active');
insert into age_groups (id, organization_id, code, name_el, name_en, gender_scope) values
  ('a7000000-0000-4000-8000-000000000004', 'a7000000-0000-4000-8000-000000000001', 'G', 'Γ', 'G', 'female');
insert into teams (id, organization_id, department_id, name, short_name, gender, age_group_id) values
  ('a7000000-0000-4000-8000-000000000005', 'a7000000-0000-4000-8000-000000000001', 'a7000000-0000-4000-8000-000000000002', 'T', 'T', 'female', 'a7000000-0000-4000-8000-000000000004');
insert into team_seasons (id, team_id, season_id, organization_id) values
  ('a7000000-0000-4000-8000-000000000006', 'a7000000-0000-4000-8000-000000000005', 'a7000000-0000-4000-8000-000000000003', 'a7000000-0000-4000-8000-000000000001');
insert into team_staff (team_season_id, user_id, role) values
  ('a7000000-0000-4000-8000-000000000006', 'b7000000-0000-4000-8000-000000000002', 'head_coach'),
  ('a7000000-0000-4000-8000-000000000006', 'b7000000-0000-4000-8000-000000000003', 'assistant_coach');

select set_config('request.jwt.claims', '{"sub":"b7000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
set local role authenticated;
select isnt(
  save_tactic(null, 'a7000000-0000-4000-8000-000000000001', '{"name":"6v5 4-2","situation":"man_up_6v5"}'::jsonb,
    '[{"data":{"tokens":[{"id":"a","kind":"own","cap":2,"x":5,"y":3}]}},{"duration_ms":2000,"data":{"tokens":[{"id":"a","kind":"own","cap":2,"x":8,"y":2}]}}]'::jsonb),
  null, 'head coach saves a two-frame play');
select is((select count(*) from tactic_frames), 2::bigint, 'frames stored');
select throws_ok(
  $$ select save_tactic(null, 'a7000000-0000-4000-8000-000000000001', '{"name":"empty"}'::jsonb, '[]'::jsonb) $$,
  '22023', null, 'a play needs at least one frame');
select lives_ok(
  $$ select save_tactic(null, 'a7000000-0000-4000-8000-000000000001', '{"name":"Private idea","visibility":"private"}'::jsonb, '[{"data":{}}]'::jsonb) $$,
  'private play saved');
reset role;

select set_config('request.jwt.claims', '{"sub":"b7000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
set local role authenticated;
select results_eq($$ select name from tactics order by name $$, $$ values ('6v5 4-2') $$, 'assistant sees shared plays only');
select is((select count(*) from tactic_frames), 2::bigint, 'and their frames');
select throws_ok(
  $$ select save_tactic((select id from tactics where name = '6v5 4-2'), 'a7000000-0000-4000-8000-000000000001', '{"name":"x"}'::jsonb, '[{"data":{}}]'::jsonb) $$,
  '42501', null, 'non-owner cannot overwrite a play');
reset role;

select set_config('request.jwt.claims', '{"sub":"b7000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*) from tactics), 0::bigint, 'other organisation sees no plays');
reset role;

select * from finish();
rollback;
