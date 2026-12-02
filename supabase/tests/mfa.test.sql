-- Admin rights require an aal2 (MFA-verified) session when the platform switch is ON.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(11);

-- Enforcement is tested with the platform switch ON.
update platform_settings set value = 'true' where key = 'require_admin_mfa';

insert into auth.users (instance_id, id, aud, role, email) values
  ('00000000-0000-0000-0000-000000000000', 'b4000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'mfa.admin@example.test'),
  ('00000000-0000-0000-0000-000000000000', 'b4000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'mfa.super@example.test');
insert into platform_admins (user_id) values ('b4000000-0000-4000-8000-000000000002');
insert into organizations (id, name, short_name, slug) values ('a4000000-0000-4000-8000-000000000001', 'Mfa', 'M', 'test-mfa');
insert into organization_members (organization_id, user_id, role) values
  ('a4000000-0000-4000-8000-000000000001', 'b4000000-0000-4000-8000-000000000001', 'club_admin');
insert into athletes (id, organization_id, first_name, last_name, date_of_birth, position) values
  ('c4000000-0000-4000-8000-000000000001', 'a4000000-0000-4000-8000-000000000001', 'Α', 'Β', '2010-01-01', 'wing');

-- club admin, password only (aal1)
select set_config('request.jwt.claims', '{"sub":"b4000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is((select count(*) from organizations), 1::bigint, 'aal1 admin still sees her organisation as a member');
select is((select count(*) from athletes), 0::bigint, 'aal1 admin gets no admin access to athletes');
select results_eq(
  $$ with u as (update athletes set archived_at = now() returning 1) select count(*)::int from u $$,
  $$ values (0) $$, 'aal1 admin cannot archive');
select throws_ok(
  $$ insert into seasons (organization_id, name, starts_on, ends_on) values ('a4000000-0000-4000-8000-000000000001', 'x', '2030-01-01', '2030-06-01') $$,
  '42501', null, 'aal1 admin cannot manage seasons');
reset role;

-- same admin after MFA (aal2)
select set_config('request.jwt.claims', '{"sub":"b4000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select is((select count(*) from athletes), 1::bigint, 'aal2 admin sees athletes');
select lives_ok(
  $$ insert into seasons (organization_id, name, starts_on, ends_on) values ('a4000000-0000-4000-8000-000000000001', 'x', '2030-01-01', '2030-06-01') $$,
  'aal2 admin manages seasons');
reset role;

-- platform admin
select set_config('request.jwt.claims', '{"sub":"b4000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is((select count(*) from organizations), 0::bigint, 'aal1 super admin has no platform access');
select is((select count(*) from platform_admins), 1::bigint, 'but can read her own platform-admin row (to be asked for MFA)');
reset role;
select set_config('request.jwt.claims', '{"sub":"b4000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select ok((select count(*) from organizations) >= 1, 'aal2 super admin sees organisations');
reset role;

-- Switch OFF (pilot default): password-only admins have admin rights.
update platform_settings set value = 'false' where key = 'require_admin_mfa';
select set_config('request.jwt.claims', '{"sub":"b4000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is((select count(*) from athletes), 1::bigint, 'with MFA switched off, aal1 admin has admin access');
select results_eq(
  $$ with u as (update platform_settings set value = 'true' returning 1) select count(*)::int from u $$,
  $$ values (0) $$, 'the MFA switch cannot be changed from the app');
reset role;

select * from finish();
rollback;
