-- Training planner: templates, session plans, copy-on-apply, access.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(9);

insert into auth.users (instance_id, id, aud, role, email) values
  ('00000000-0000-0000-0000-000000000000', 'b6000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'pl.head@example.test'),
  ('00000000-0000-0000-0000-000000000000', 'b6000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'pl.asst@example.test'),
  ('00000000-0000-0000-0000-000000000000', 'b6000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 'pl.head2@example.test');
insert into organizations (id, name, short_name, slug) values ('a6000000-0000-4000-8000-000000000001', 'Pl', 'P', 'test-pl');
insert into departments (id, organization_id, name) values ('a6000000-0000-4000-8000-000000000002', 'a6000000-0000-4000-8000-000000000001', 'WP');
insert into organization_members (organization_id, user_id, role) values
  ('a6000000-0000-4000-8000-000000000001', 'b6000000-0000-4000-8000-000000000002', 'member'),
  ('a6000000-0000-4000-8000-000000000001', 'b6000000-0000-4000-8000-000000000003', 'member'),
  ('a6000000-0000-4000-8000-000000000001', 'b6000000-0000-4000-8000-000000000004', 'member');
insert into seasons (id, organization_id, name, starts_on, ends_on, status) values
  ('a6000000-0000-4000-8000-000000000003', 'a6000000-0000-4000-8000-000000000001', 's', current_date - 10, current_date + 300, 'active');
insert into age_groups (id, organization_id, code, name_el, name_en, gender_scope) values
  ('a6000000-0000-4000-8000-000000000004', 'a6000000-0000-4000-8000-000000000001', 'G', 'Γ', 'G', 'female');
insert into teams (id, organization_id, department_id, name, short_name, gender, age_group_id) values
  ('a6000000-0000-4000-8000-000000000005', 'a6000000-0000-4000-8000-000000000001', 'a6000000-0000-4000-8000-000000000002', 'T1', 'T1', 'female', 'a6000000-0000-4000-8000-000000000004'),
  ('a6000000-0000-4000-8000-000000000008', 'a6000000-0000-4000-8000-000000000001', 'a6000000-0000-4000-8000-000000000002', 'T2', 'T2', 'female', 'a6000000-0000-4000-8000-000000000004');
insert into team_seasons (id, team_id, season_id, organization_id) values
  ('a6000000-0000-4000-8000-000000000006', 'a6000000-0000-4000-8000-000000000005', 'a6000000-0000-4000-8000-000000000003', 'a6000000-0000-4000-8000-000000000001'),
  ('a6000000-0000-4000-8000-000000000009', 'a6000000-0000-4000-8000-000000000008', 'a6000000-0000-4000-8000-000000000003', 'a6000000-0000-4000-8000-000000000001');
insert into team_staff (team_season_id, user_id, role) values
  ('a6000000-0000-4000-8000-000000000006', 'b6000000-0000-4000-8000-000000000002', 'head_coach'),
  ('a6000000-0000-4000-8000-000000000006', 'b6000000-0000-4000-8000-000000000003', 'assistant_coach'),
  ('a6000000-0000-4000-8000-000000000009', 'b6000000-0000-4000-8000-000000000004', 'head_coach');
insert into training_sessions (id, team_season_id, starts_at, ends_at) values
  ('d6000000-0000-4000-8000-000000000001', 'a6000000-0000-4000-8000-000000000006', now() + interval '1 day', now() + interval '1 day 2 hours');

select set_config('request.jwt.claims', '{"sub":"b6000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$ select save_training_plan('e6000000-0000-4000-8000-000000000001'::uuid, 'a6000000-0000-4000-8000-000000000001', 'x', '', 'organization', '[]') $$,
  '42501', null, 'editing a plan that does not exist (or is not yours) is refused');
select isnt(
  save_training_plan(null, 'a6000000-0000-4000-8000-000000000001', 'Τρίτη τεχνική', 'desc', 'organization',
    '[{"title":"Ζέσταμα","minutes":15},{"title":"Σουτ","minutes":30,"notes":"5μ"},{"title":"Παιχνίδι","minutes":45}]'::jsonb),
  null, 'head coach saves a template with 3 blocks');
select is((select count(*) from plan_blocks), 3::bigint, 'blocks stored in order');
select is(apply_plan_to_session((select id from training_plans where name = 'Τρίτη τεχνική'), 'd6000000-0000-4000-8000-000000000001'),
  3, 'template applied to a session');
select results_eq($$ select title from session_blocks order by position $$, $$ values ('Ζέσταμα'), ('Σουτ'), ('Παιχνίδι') $$, 'session blocks copied in order');
select lives_ok(
  $$ select save_training_plan((select id from training_plans where name = 'Τρίτη τεχνική'), 'a6000000-0000-4000-8000-000000000001',
       'Τρίτη τεχνική', '', 'organization', '[{"title":"Αλλαγμένο","minutes":10}]'::jsonb) $$,
  'template edited later');
select is((select count(*) from session_blocks), 3::bigint, 'editing the template does not change the session (copy-on-apply)');
reset role;

select set_config('request.jwt.claims', '{"sub":"b6000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
set local role authenticated;
select is(save_session_blocks('d6000000-0000-4000-8000-000000000001', '[{"title":"Μόνο κολύμβηση","minutes":60}]'::jsonb), 1,
  'assistant coach edits the session plan');
reset role;

select set_config('request.jwt.claims', '{"sub":"b6000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$ select save_session_blocks('d6000000-0000-4000-8000-000000000001', '[]'::jsonb) $$,
  '42501', null, 'coach of another team cannot plan this session');
reset role;

select * from finish();
rollback;
