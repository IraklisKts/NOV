-- Announcements: audience scoping and who may publish.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(11);

insert into auth.users (instance_id, id, aud, role, email) values
  ('00000000-0000-0000-0000-000000000000', 'b2000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'an.admin@example.test'),
  ('00000000-0000-0000-0000-000000000000', 'b2000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'an.head1@example.test'),
  ('00000000-0000-0000-0000-000000000000', 'b2000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'an.asst1@example.test'),
  ('00000000-0000-0000-0000-000000000000', 'b2000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 'an.head2@example.test'),
  ('00000000-0000-0000-0000-000000000000', 'b2000000-0000-4000-8000-000000000005', 'authenticated', 'authenticated', 'an.other@example.test');
insert into organizations (id, name, short_name, slug) values
  ('a2000000-0000-4000-8000-000000000001', 'An', 'A', 'test-an'),
  ('a2000000-0000-4000-8000-000000000009', 'Other', 'O', 'test-an-other');
insert into departments (id, organization_id, name) values ('a2000000-0000-4000-8000-000000000002', 'a2000000-0000-4000-8000-000000000001', 'WP');
insert into organization_members (organization_id, user_id, role) values
  ('a2000000-0000-4000-8000-000000000001', 'b2000000-0000-4000-8000-000000000001', 'club_admin'),
  ('a2000000-0000-4000-8000-000000000001', 'b2000000-0000-4000-8000-000000000002', 'member'),
  ('a2000000-0000-4000-8000-000000000001', 'b2000000-0000-4000-8000-000000000003', 'member'),
  ('a2000000-0000-4000-8000-000000000001', 'b2000000-0000-4000-8000-000000000004', 'member'),
  ('a2000000-0000-4000-8000-000000000009', 'b2000000-0000-4000-8000-000000000005', 'member');
insert into seasons (id, organization_id, name, starts_on, ends_on, status) values
  ('a2000000-0000-4000-8000-000000000003', 'a2000000-0000-4000-8000-000000000001', 's', current_date - 10, current_date + 300, 'active');
insert into age_groups (id, organization_id, code, name_el, name_en, gender_scope) values
  ('a2000000-0000-4000-8000-000000000004', 'a2000000-0000-4000-8000-000000000001', 'G', 'Γ', 'G', 'female');
insert into teams (id, organization_id, department_id, name, short_name, gender, age_group_id) values
  ('a2000000-0000-4000-8000-000000000005', 'a2000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000002', 'T1', 'T1', 'female', 'a2000000-0000-4000-8000-000000000004'),
  ('a2000000-0000-4000-8000-000000000006', 'a2000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000002', 'T2', 'T2', 'female', 'a2000000-0000-4000-8000-000000000004');
insert into team_seasons (id, team_id, season_id, organization_id) values
  ('a2000000-0000-4000-8000-000000000007', 'a2000000-0000-4000-8000-000000000005', 'a2000000-0000-4000-8000-000000000003', 'a2000000-0000-4000-8000-000000000001'),
  ('a2000000-0000-4000-8000-000000000008', 'a2000000-0000-4000-8000-000000000006', 'a2000000-0000-4000-8000-000000000003', 'a2000000-0000-4000-8000-000000000001');
insert into team_staff (team_season_id, user_id, role) values
  ('a2000000-0000-4000-8000-000000000007', 'b2000000-0000-4000-8000-000000000002', 'head_coach'),
  ('a2000000-0000-4000-8000-000000000007', 'b2000000-0000-4000-8000-000000000003', 'assistant_coach'),
  ('a2000000-0000-4000-8000-000000000008', 'b2000000-0000-4000-8000-000000000004', 'head_coach');

-- head coach T1
select set_config('request.jwt.claims', '{"sub":"b2000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
set local role authenticated;
select lives_ok(
  $$ select publish_announcement('a2000000-0000-4000-8000-000000000001', 'T1 news', 'body', false, null, array['a2000000-0000-4000-8000-000000000007']::uuid[]) $$,
  'head coach posts to her own team season');
select throws_ok(
  $$ select publish_announcement('a2000000-0000-4000-8000-000000000001', 'all', 'body') $$,
  '42501', null, 'head coach cannot post to the whole club');
select throws_ok(
  $$ select publish_announcement('a2000000-0000-4000-8000-000000000001', 'T2', 'body', false, null, array['a2000000-0000-4000-8000-000000000008']::uuid[]) $$,
  '42501', null, 'head coach cannot post to another team');
select throws_ok(
  $$ insert into announcements (organization_id, title, body) values ('a2000000-0000-4000-8000-000000000001', 'x', 'y') $$,
  '42501', null, 'direct inserts are not allowed');
reset role;

-- club admin
select set_config('request.jwt.claims', '{"sub":"b2000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select lives_ok(
  $$ select publish_announcement('a2000000-0000-4000-8000-000000000001', 'Club news', 'body', true) $$,
  'admin posts to the whole club');
select lives_ok(
  $$ select publish_announcement('a2000000-0000-4000-8000-000000000001', 'Expired', 'body', false, now() + interval '1 second') $$,
  'admin posts a short-lived announcement');
reset role;
update announcements set published_at = now() - interval '2 days', expires_at = now() - interval '1 day' where title = 'Expired';

-- assistant T1
select set_config('request.jwt.claims', '{"sub":"b2000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
set local role authenticated;
select results_eq($$ select title from announcements order by title $$, $$ values ('Club news'), ('T1 news') $$,
  'assistant T1 sees club-wide and T1 news, not expired ones');
select throws_ok(
  $$ select publish_announcement('a2000000-0000-4000-8000-000000000001', 'x', 'y', false, null, array['a2000000-0000-4000-8000-000000000007']::uuid[]) $$,
  '42501', null, 'assistant cannot publish');
reset role;

-- head coach T2
select set_config('request.jwt.claims', '{"sub":"b2000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
set local role authenticated;
select results_eq($$ select title from announcements order by title $$, $$ values ('Club news') $$,
  'coach of another team does not see T1 news');
select results_eq(
  $$ with d as (delete from announcements where title = 'Club news' returning 1) select count(*)::int from d $$,
  $$ values (0) $$, 'non-author cannot delete');
reset role;

-- other organisation
select set_config('request.jwt.claims', '{"sub":"b2000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*) from announcements), 0::bigint, 'other organisation sees nothing');
reset role;

select * from finish();
rollback;
