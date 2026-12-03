-- Ergometric targets: validation and access.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(6);

insert into auth.users (instance_id, id, aud, role, email) values
  ('00000000-0000-0000-0000-000000000000', 'bc000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'tg.head@example.test'),
  ('00000000-0000-0000-0000-000000000000', 'bc000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'tg.asst@example.test');
insert into organizations (id, name, short_name, slug) values
  ('ac000000-0000-4000-8000-000000000001', 'Tg', 'T', 'test-tg'),
  ('ac000000-0000-4000-8000-000000000011', 'Other', 'O', 'test-tg-other');
insert into departments (id, organization_id, name) values ('ac000000-0000-4000-8000-000000000002', 'ac000000-0000-4000-8000-000000000001', 'WP');
insert into organization_members (organization_id, user_id, role) values
  ('ac000000-0000-4000-8000-000000000001', 'bc000000-0000-4000-8000-000000000002', 'member'),
  ('ac000000-0000-4000-8000-000000000001', 'bc000000-0000-4000-8000-000000000003', 'member');
insert into seasons (id, organization_id, name, starts_on, ends_on, status) values
  ('ac000000-0000-4000-8000-000000000003', 'ac000000-0000-4000-8000-000000000001', 's', current_date - 30, current_date + 300, 'active');
insert into age_groups (id, organization_id, code, name_el, name_en, gender_scope) values
  ('ac000000-0000-4000-8000-000000000004', 'ac000000-0000-4000-8000-000000000001', 'G', 'Γ', 'G', 'female'),
  ('ac000000-0000-4000-8000-000000000014', 'ac000000-0000-4000-8000-000000000011', 'X', 'Χ', 'X', 'female');
insert into teams (id, organization_id, department_id, name, short_name, gender, age_group_id) values
  ('ac000000-0000-4000-8000-000000000005', 'ac000000-0000-4000-8000-000000000001', 'ac000000-0000-4000-8000-000000000002', 'T1', 'T1', 'female', 'ac000000-0000-4000-8000-000000000004');
insert into team_seasons (id, team_id, season_id, organization_id) values
  ('ac000000-0000-4000-8000-000000000006', 'ac000000-0000-4000-8000-000000000005', 'ac000000-0000-4000-8000-000000000003', 'ac000000-0000-4000-8000-000000000001');
insert into team_staff (team_season_id, user_id, role) values
  ('ac000000-0000-4000-8000-000000000006', 'bc000000-0000-4000-8000-000000000002', 'head_coach'),
  ('ac000000-0000-4000-8000-000000000006', 'bc000000-0000-4000-8000-000000000003', 'assistant_coach');

select set_config('request.jwt.claims', '{"sub":"bc000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
set local role authenticated;
select lives_ok($$ insert into ergo_targets (test_id, age_group_id, target_value, basic_value)
  select id, 'ac000000-0000-4000-8000-000000000004', 32.5, 34.5 from ergo_tests
  where organization_id = 'ac000000-0000-4000-8000-000000000001' and code = 'swim_50_free' $$, 'head coach sets a target');
select throws_ok($$ insert into ergo_targets (test_id, age_group_id, target_value, basic_value)
  select id, 'ac000000-0000-4000-8000-000000000004', 45, 50 from ergo_tests
  where organization_id = 'ac000000-0000-4000-8000-000000000001' and code = 'water_jump' $$,
  '23514', null, 'the minimum must be on the easier side of the target');
select throws_ok($$ insert into ergo_targets (test_id, age_group_id, target_value)
  select id, 'ac000000-0000-4000-8000-000000000014', 45 from ergo_tests
  where organization_id = 'ac000000-0000-4000-8000-000000000001' and code = 'water_jump' $$,
  '23514', null, 'age groups of another club are rejected');
reset role;

select set_config('request.jwt.claims', '{"sub":"bc000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*) from ergo_targets), 1::bigint, 'assistants read the targets');
select throws_ok($$ insert into ergo_targets (test_id, age_group_id, target_value)
  select id, 'ac000000-0000-4000-8000-000000000004', 15 from ergo_tests
  where organization_id = 'ac000000-0000-4000-8000-000000000001' and code = 'swim_25_free' $$,
  '42501', null, 'assistants cannot set targets');
update ergo_targets set target_value = 1;
select is((select target_value from ergo_targets), 32.500::numeric, 'nor change them');
reset role;

select * from finish();
rollback;
