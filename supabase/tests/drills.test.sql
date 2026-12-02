-- Drill library: visibility, ownership, categories.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(10);

insert into auth.users (instance_id, id, aud, role, email) values
  ('00000000-0000-0000-0000-000000000000', 'b5000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'dr.head@example.test'),
  ('00000000-0000-0000-0000-000000000000', 'b5000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'dr.asst@example.test'),
  ('00000000-0000-0000-0000-000000000000', 'b5000000-0000-4000-8000-000000000005', 'authenticated', 'authenticated', 'dr.other@example.test');
insert into organizations (id, name, short_name, slug) values
  ('a5000000-0000-4000-8000-000000000001', 'Dr', 'D', 'test-dr'),
  ('a5000000-0000-4000-8000-000000000009', 'Other', 'O', 'test-dr-other');
insert into departments (id, organization_id, name) values ('a5000000-0000-4000-8000-000000000002', 'a5000000-0000-4000-8000-000000000001', 'WP');
insert into organization_members (organization_id, user_id, role) values
  ('a5000000-0000-4000-8000-000000000001', 'b5000000-0000-4000-8000-000000000002', 'member'),
  ('a5000000-0000-4000-8000-000000000001', 'b5000000-0000-4000-8000-000000000003', 'member'),
  ('a5000000-0000-4000-8000-000000000009', 'b5000000-0000-4000-8000-000000000005', 'member');
insert into seasons (id, organization_id, name, starts_on, ends_on, status) values
  ('a5000000-0000-4000-8000-000000000003', 'a5000000-0000-4000-8000-000000000001', 's', current_date - 10, current_date + 300, 'active');
insert into age_groups (id, organization_id, code, name_el, name_en, gender_scope) values
  ('a5000000-0000-4000-8000-000000000004', 'a5000000-0000-4000-8000-000000000001', 'G', 'Γ', 'G', 'female');
insert into teams (id, organization_id, department_id, name, short_name, gender, age_group_id) values
  ('a5000000-0000-4000-8000-000000000005', 'a5000000-0000-4000-8000-000000000001', 'a5000000-0000-4000-8000-000000000002', 'T', 'T', 'female', 'a5000000-0000-4000-8000-000000000004');
insert into team_seasons (id, team_id, season_id, organization_id) values
  ('a5000000-0000-4000-8000-000000000006', 'a5000000-0000-4000-8000-000000000005', 'a5000000-0000-4000-8000-000000000003', 'a5000000-0000-4000-8000-000000000001');
insert into team_staff (team_season_id, user_id, role) values
  ('a5000000-0000-4000-8000-000000000006', 'b5000000-0000-4000-8000-000000000002', 'head_coach'),
  ('a5000000-0000-4000-8000-000000000006', 'b5000000-0000-4000-8000-000000000003', 'assistant_coach');

select is((select count(*) from drill_categories where organization_id = 'a5000000-0000-4000-8000-000000000001'), 11::bigint,
  'new organisations get the 11 default drill categories');

select set_config('request.jwt.claims', '{"sub":"b5000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
set local role authenticated;
select lives_ok(
  $$ select save_drill(null, 'a5000000-0000-4000-8000-000000000001',
       '{"name":"Shared drill","difficulty":2,"instructions":["Swim","Pass"],"video_urls":["https://example.com/v"]}'::jsonb,
       (select array_agg(id) from drill_categories where code in ('swimming','passing') and organization_id = 'a5000000-0000-4000-8000-000000000001')) $$,
  'head coach creates a shared drill with categories');
select lives_ok(
  $$ select save_drill(null, 'a5000000-0000-4000-8000-000000000001', '{"name":"My private drill","visibility":"private"}'::jsonb, '{}') $$,
  'head coach creates a private drill');
select is((select count(*) from drill_category_links l join drills d on d.id = l.drill_id where d.name = 'Shared drill'), 2::bigint, 'categories linked');
select throws_ok(
  $$ select save_drill(null, 'a5000000-0000-4000-8000-000000000001', '{"name":"Bad","video_urls":["javascript:alert(1)"]}'::jsonb, '{}') $$,
  '23514', null, 'only https video links are accepted');
reset role;

select set_config('request.jwt.claims', '{"sub":"b5000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
set local role authenticated;
select results_eq($$ select name from drills order by name $$, $$ values ('Shared drill') $$, 'assistant sees shared drills, not others'' private ones');
select results_eq(
  $$ with u as (update drills set name = 'Hacked' where name = 'Shared drill' returning 1) select count(*)::int from u $$,
  $$ values (0) $$, 'non-owner cannot edit a drill');
select lives_ok(
  $$ insert into drill_favorites (user_id, drill_id) select 'b5000000-0000-4000-8000-000000000003', id from drills where name = 'Shared drill' $$,
  'assistant favourites a drill');
select results_eq(
  $$ with d as (delete from drills returning 1) select count(*)::int from d $$,
  $$ values (0) $$, 'drills cannot be deleted (only archived)');
reset role;

select set_config('request.jwt.claims', '{"sub":"b5000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*) from drills), 0::bigint, 'other organisation sees no drills');
reset role;

select * from finish();
rollback;
