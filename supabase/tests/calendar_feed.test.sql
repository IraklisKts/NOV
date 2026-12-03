-- Private calendar feed: token handling, scope and access.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(11);

insert into auth.users (instance_id, id, aud, role, email) values
  ('00000000-0000-0000-0000-000000000000', 'bd000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'cf.coach@example.test'),
  ('00000000-0000-0000-0000-000000000000', 'bd000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'cf.other@example.test');
insert into organizations (id, name, short_name, slug) values ('ad000000-0000-4000-8000-000000000001', 'Cf', 'C', 'test-cf');
insert into departments (id, organization_id, name) values ('ad000000-0000-4000-8000-000000000002', 'ad000000-0000-4000-8000-000000000001', 'WP');
insert into organization_members (organization_id, user_id, role) values
  ('ad000000-0000-4000-8000-000000000001', 'bd000000-0000-4000-8000-000000000002', 'member'),
  ('ad000000-0000-4000-8000-000000000001', 'bd000000-0000-4000-8000-000000000003', 'member');
insert into seasons (id, organization_id, name, starts_on, ends_on, status) values
  ('ad000000-0000-4000-8000-000000000003', 'ad000000-0000-4000-8000-000000000001', 's', current_date - 30, current_date + 300, 'active');
insert into age_groups (id, organization_id, code, name_el, name_en, gender_scope) values
  ('ad000000-0000-4000-8000-000000000004', 'ad000000-0000-4000-8000-000000000001', 'G', 'Γ', 'G', 'female');
insert into teams (id, organization_id, department_id, name, short_name, gender, age_group_id) values
  ('ad000000-0000-4000-8000-000000000005', 'ad000000-0000-4000-8000-000000000001', 'ad000000-0000-4000-8000-000000000002', 'Team A', 'A', 'female', 'ad000000-0000-4000-8000-000000000004'),
  ('ad000000-0000-4000-8000-000000000015', 'ad000000-0000-4000-8000-000000000001', 'ad000000-0000-4000-8000-000000000002', 'Team B', 'B', 'female', 'ad000000-0000-4000-8000-000000000004');
insert into team_seasons (id, team_id, season_id, organization_id) values
  ('ad000000-0000-4000-8000-000000000006', 'ad000000-0000-4000-8000-000000000005', 'ad000000-0000-4000-8000-000000000003', 'ad000000-0000-4000-8000-000000000001'),
  ('ad000000-0000-4000-8000-000000000016', 'ad000000-0000-4000-8000-000000000015', 'ad000000-0000-4000-8000-000000000003', 'ad000000-0000-4000-8000-000000000001');
insert into team_staff (team_season_id, user_id, role) values
  ('ad000000-0000-4000-8000-000000000006', 'bd000000-0000-4000-8000-000000000002', 'head_coach'),
  ('ad000000-0000-4000-8000-000000000016', 'bd000000-0000-4000-8000-000000000003', 'head_coach');
insert into training_sessions (organization_id, team_season_id, starts_at, ends_at, title) values
  ('ad000000-0000-4000-8000-000000000001', 'ad000000-0000-4000-8000-000000000006', now() + interval '1 day', now() + interval '1 day 90 minutes', 'A session'),
  ('ad000000-0000-4000-8000-000000000001', 'ad000000-0000-4000-8000-000000000006', now() - interval '60 days', now() - interval '60 days' + interval '1 hour', 'Too old'),
  ('ad000000-0000-4000-8000-000000000001', 'ad000000-0000-4000-8000-000000000016', now() + interval '1 day', now() + interval '1 day 1 hour', 'B session');
insert into competitions (id, organization_id, season_id, name, level, gender, roster_min, roster_max, periods, period_seconds, overtime_rule, cap_number_min, cap_number_max, goalkeeper_caps)
values ('ed000000-0000-4000-8000-000000000001', 'ad000000-0000-4000-8000-000000000001', 'ad000000-0000-4000-8000-000000000003', 'L', 'youth', 'female', 7, 13, 4, 420, 'none', 1, 15, '{1,13}');
insert into opponents (id, organization_id, club_name) values ('ed000000-0000-4000-8000-000000000002', 'ad000000-0000-4000-8000-000000000001', 'Opp');
insert into matches (team_season_id, opponent_id, competition_id, starts_at, is_home) values
  ('ad000000-0000-4000-8000-000000000006', 'ed000000-0000-4000-8000-000000000002', 'ed000000-0000-4000-8000-000000000001', now() + interval '3 days', true);

-- The coach creates a link
select set_config('request.jwt.claims', '{"sub":"bd000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
set local role authenticated;
create temporary table tok as select public.create_calendar_feed() as t;
select matches((select t from tok), '^[0-9a-f]{64}$', 'the token is 32 random bytes in hex');
select isnt((select token_hash from calendar_feeds), (select t from tok), 'only the hash is stored');
select throws_ok($$ insert into calendar_feeds (user_id, token_hash) values (auth.uid(), repeat('a', 64)) $$,
  '42501', null, 'links cannot be inserted directly');
reset role;

-- Anonymous calendar apps read the feed with the token only
grant select on tok to anon;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select results_eq($$ select kind, title from public.calendar_feed((select t from tok)) $$,
  $$ values ('training'::text, 'A session'::text), ('match', 'Opp') $$,
  'feed has the coach''s team sessions and matches in the window only');
select is((select count(*) from public.calendar_feed(repeat('0', 64))), 0::bigint, 'an unknown token returns nothing');
select is((select count(*) from public.calendar_feed('not a token')), 0::bigint, 'a malformed token returns nothing');
select throws_ok($$ select * from calendar_feeds $$, '42501', null, 'anon cannot read the links table');
reset role;
select isnt((select last_used_at from calendar_feeds), null, 'use is recorded');

-- Others can't see the link; regenerating invalidates the old token
select set_config('request.jwt.claims', '{"sub":"bd000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*) from calendar_feeds), 0::bigint, 'other users do not see the link');
reset role;
select set_config('request.jwt.claims', '{"sub":"bd000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
set local role authenticated;
select public.create_calendar_feed();
reset role;
select is((select count(*) from public.calendar_feed((select t from tok))), 0::bigint, 'a regenerated link invalidates the old one');

-- Leaving the team removes its events from the feed
update team_staff set starts_on = current_date - 10, ends_on = current_date - 1 where user_id = 'bd000000-0000-4000-8000-000000000003';
select set_config('request.jwt.claims', '{"sub":"bd000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
set local role authenticated;
create temporary table tok2 as select public.create_calendar_feed() as t;
reset role;
select is((select count(*) from public.calendar_feed((select t from tok2))), 0::bigint, 'former staff get an empty feed');

select * from finish();
rollback;
