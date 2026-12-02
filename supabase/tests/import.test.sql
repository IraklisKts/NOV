-- CSV import RPC: admin only, minimised fields, no duplicates, all-or-nothing.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(7);

insert into auth.users (instance_id, id, aud, role, email) values
  ('00000000-0000-0000-0000-000000000000', 'b1000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'imp.admin@example.test'),
  ('00000000-0000-0000-0000-000000000000', 'b1000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'imp.head@example.test');
insert into organizations (id, name, short_name, slug) values ('a1000000-0000-4000-8000-000000000001', 'Imp', 'I', 'test-imp');
insert into departments (id, organization_id, name) values ('a1000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000001', 'WP');
insert into organization_members (organization_id, user_id, role) values
  ('a1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001', 'club_admin'),
  ('a1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000002', 'member');
insert into seasons (id, organization_id, name, starts_on, ends_on, status) values
  ('a1000000-0000-4000-8000-000000000003', 'a1000000-0000-4000-8000-000000000001', 's', current_date - 10, current_date + 300, 'active');
insert into age_groups (id, organization_id, code, name_el, name_en, gender_scope) values
  ('a1000000-0000-4000-8000-000000000004', 'a1000000-0000-4000-8000-000000000001', 'G', 'Γ', 'G', 'female');
insert into teams (id, organization_id, department_id, name, short_name, gender, age_group_id) values
  ('a1000000-0000-4000-8000-000000000005', 'a1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002', 'T', 'T', 'female', 'a1000000-0000-4000-8000-000000000004');
insert into team_seasons (id, team_id, season_id, organization_id) values
  ('a1000000-0000-4000-8000-000000000006', 'a1000000-0000-4000-8000-000000000005', 'a1000000-0000-4000-8000-000000000003', 'a1000000-0000-4000-8000-000000000001');
insert into team_staff (team_season_id, user_id, role) values
  ('a1000000-0000-4000-8000-000000000006', 'b1000000-0000-4000-8000-000000000002', 'head_coach');

-- head coach may not import
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$ select import_athletes('a1000000-0000-4000-8000-000000000006', '[{"first_name":"Α","last_name":"Β","date_of_birth":"2010-01-01","position":"wing"}]'::jsonb) $$,
  '42501', null, 'head coach cannot import');
reset role;

select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select is(
  import_athletes('a1000000-0000-4000-8000-000000000006',
    '[{"first_name":"Άννα","last_name":"Ένα","date_of_birth":"2010-01-01","position":"wing","cap_number":3},
      {"first_name":"Βάσω","last_name":"Δύο","date_of_birth":"2011-02-02","position":"goalkeeper","status":"injured","roster_role":"guest"}]'::jsonb, 'a.csv'),
  '{"created": 2, "linked": 0, "skipped": 0}'::jsonb, 'admin imports two athletes');
select is((select count(*) from athlete_team_assignments where team_season_id = 'a1000000-0000-4000-8000-000000000006'), 2::bigint, 'both are on the roster');
select is(
  import_athletes('a1000000-0000-4000-8000-000000000006', '[{"first_name":"αννα","last_name":"ενα","date_of_birth":"2010-01-01","position":"wing"}]'::jsonb),
  '{"created": 0, "linked": 0, "skipped": 1}'::jsonb, 're-importing the same athlete (accent/case-insensitive) creates no duplicate');
select is((select count(*) from athletes where organization_id = 'a1000000-0000-4000-8000-000000000001'), 2::bigint, 'still two athletes');
select throws_ok(
  $$ select import_athletes('a1000000-0000-4000-8000-000000000006',
       '[{"first_name":"Γ","last_name":"Γ","date_of_birth":"2010-01-01","position":"wing"},
         {"first_name":"Δ","last_name":"Δ","date_of_birth":"2010-01-01","position":"striker"}]'::jsonb) $$,
  '22P02', null, 'an invalid row aborts the whole import');
select is((select count(*) from athletes where first_name = 'Γ'), 0::bigint, 'nothing from the failed import was saved');
reset role;

select * from finish();
rollback;
