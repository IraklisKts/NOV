-- M2.5: plan versions, one final per match, attaching plays.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(12);

insert into auth.users (instance_id, id, aud, role, email) values
  ('00000000-0000-0000-0000-000000000000', 'b8000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'mp.head@example.test'),
  ('00000000-0000-0000-0000-000000000000', 'b8000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'mp.asst@example.test'),
  ('00000000-0000-0000-0000-000000000000', 'b8000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 'mp.head2@example.test');
insert into organizations (id, name, short_name, slug) values ('a8000000-0000-4000-8000-000000000001', 'Mp', 'M', 'test-mp');
insert into departments (id, organization_id, name) values ('a8000000-0000-4000-8000-000000000002', 'a8000000-0000-4000-8000-000000000001', 'WP');
insert into organization_members (organization_id, user_id, role) values
  ('a8000000-0000-4000-8000-000000000001', 'b8000000-0000-4000-8000-000000000002', 'member'),
  ('a8000000-0000-4000-8000-000000000001', 'b8000000-0000-4000-8000-000000000003', 'member'),
  ('a8000000-0000-4000-8000-000000000001', 'b8000000-0000-4000-8000-000000000004', 'member');
insert into seasons (id, organization_id, name, starts_on, ends_on, status) values
  ('a8000000-0000-4000-8000-000000000003', 'a8000000-0000-4000-8000-000000000001', 's', current_date - 10, current_date + 300, 'active');
insert into age_groups (id, organization_id, code, name_el, name_en, gender_scope) values
  ('a8000000-0000-4000-8000-000000000004', 'a8000000-0000-4000-8000-000000000001', 'G', 'Γ', 'G', 'female');
insert into teams (id, organization_id, department_id, name, short_name, gender, age_group_id) values
  ('a8000000-0000-4000-8000-000000000005', 'a8000000-0000-4000-8000-000000000001', 'a8000000-0000-4000-8000-000000000002', 'T1', 'T1', 'female', 'a8000000-0000-4000-8000-000000000004'),
  ('a8000000-0000-4000-8000-000000000015', 'a8000000-0000-4000-8000-000000000001', 'a8000000-0000-4000-8000-000000000002', 'T2', 'T2', 'female', 'a8000000-0000-4000-8000-000000000004');
insert into team_seasons (id, team_id, season_id, organization_id) values
  ('a8000000-0000-4000-8000-000000000006', 'a8000000-0000-4000-8000-000000000005', 'a8000000-0000-4000-8000-000000000003', 'a8000000-0000-4000-8000-000000000001'),
  ('a8000000-0000-4000-8000-000000000016', 'a8000000-0000-4000-8000-000000000015', 'a8000000-0000-4000-8000-000000000003', 'a8000000-0000-4000-8000-000000000001');
insert into team_staff (team_season_id, user_id, role) values
  ('a8000000-0000-4000-8000-000000000006', 'b8000000-0000-4000-8000-000000000002', 'head_coach'),
  ('a8000000-0000-4000-8000-000000000006', 'b8000000-0000-4000-8000-000000000003', 'assistant_coach'),
  ('a8000000-0000-4000-8000-000000000016', 'b8000000-0000-4000-8000-000000000004', 'head_coach');
insert into athletes (id, organization_id, first_name, last_name, date_of_birth, position)
select ('c8000000-0000-4000-8000-0000000000' || (10 + g))::uuid, 'a8000000-0000-4000-8000-000000000001', 'Π', g::text, '2010-06-01',
       case when g <= 2 then 'goalkeeper'::playing_position else 'driver' end
from generate_series(1, 8) g;
insert into athlete_team_assignments (athlete_id, team_season_id, starts_on)
select ('c8000000-0000-4000-8000-0000000000' || (10 + g))::uuid, 'a8000000-0000-4000-8000-000000000006', current_date - 10 from generate_series(1, 8) g;
insert into competitions (id, organization_id, season_id, name, level, gender, roster_min, roster_max, periods, period_seconds, overtime_rule, cap_number_min, cap_number_max, goalkeeper_caps)
values ('e8000000-0000-4000-8000-000000000001', 'a8000000-0000-4000-8000-000000000001', 'a8000000-0000-4000-8000-000000000003', 'L', 'youth', 'female', 7, 13, 4, 420, 'none', 1, 15, '{1,13}');
insert into opponents (id, organization_id, club_name) values ('e8000000-0000-4000-8000-000000000002', 'a8000000-0000-4000-8000-000000000001', 'Opp');
insert into matches (id, team_season_id, opponent_id, competition_id, starts_at, is_home) values
  ('e8000000-0000-4000-8000-000000000003', 'a8000000-0000-4000-8000-000000000006', 'e8000000-0000-4000-8000-000000000002', 'e8000000-0000-4000-8000-000000000001', now() + interval '5 days', true);
insert into training_sessions (id, team_season_id, starts_at, ends_at) values
  ('d8000000-0000-4000-8000-000000000001', 'a8000000-0000-4000-8000-000000000006', now() + interval '1 day', now() + interval '1 day 2 hours');

select set_config('request.jwt.claims', '{"sub":"b8000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
set local role authenticated;
-- a valid v1 plan
select save_match_plan('e8000000-0000-4000-8000-000000000003', 'v1 notes', 'opp',
  (select jsonb_agg(jsonb_build_object('athlete_id', a.id, 'cap_number', 10 + g - 10 + 0, 'is_starter', g <= 7, 'is_goalkeeper', g in (1, 8)))
   from (select ('c8000000-0000-4000-8000-0000000000' || (10 + g))::uuid as id, g from generate_series(1, 8) g) a)) ;
update match_plan_players set cap_number = case when is_goalkeeper and is_starter then 1 when is_goalkeeper then 13 else cap_number end;
select save_tactic(null, 'a8000000-0000-4000-8000-000000000001', '{"name":"Shared play"}'::jsonb, '[{"data":{}}]'::jsonb);
select save_tactic(null, 'a8000000-0000-4000-8000-000000000001', '{"name":"Head private","visibility":"private"}'::jsonb, '[{"data":{}}]'::jsonb);

select lives_ok(
  $$ insert into tactic_links (tactic_id, match_plan_id) select t.id, p.id from tactics t, match_plans p where t.name = 'Shared play' $$,
  'head coach attaches a play to the match plan');
select lives_ok(
  $$ insert into tactic_links (tactic_id, training_session_id) select id, 'd8000000-0000-4000-8000-000000000001' from tactics where name = 'Shared play' $$,
  'and to a training session');
select is(
  create_match_plan_version('e8000000-0000-4000-8000-000000000003', (select id from match_plans where version_no = 1), 'Plan B') is not null,
  true, 'version 2 created as a copy');
select is((select count(*) from match_plan_players p join match_plans m on m.id = p.match_plan_id where m.version_no = 2), 8::bigint, 'players copied');
select is((select count(*) from tactic_links l join match_plans m on m.id = l.match_plan_id where m.version_no = 2), 1::bigint, 'attached plays copied');
select is((finalize_match_plan((select id from match_plans where version_no = 1)) ->> 'finalized')::boolean, true, 'v1 finalised');
select is((finalize_match_plan((select id from match_plans where version_no = 2)) ->> 'finalized')::boolean, true, 'v2 finalised');
select results_eq($$ select version_no::int, status::text from match_plans order by version_no $$, $$ values (1, 'draft'), (2, 'final') $$,
  'finalising v2 demoted v1: one final plan per match');
select throws_ok(
  $$ select save_match_plan_version((select id from match_plans where version_no = 2), 'x', '', '', '[]'::jsonb) $$,
  '42501', null, 'a final version cannot be edited');
reset role;

select set_config('request.jwt.claims', '{"sub":"b8000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*) from tactic_links), 3::bigint, 'assistant sees the attached shared plays');
reset role;

select set_config('request.jwt.claims', '{"sub":"b8000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*) from tactic_links), 0::bigint, 'coach of another team sees no links');
select throws_ok(
  $$ insert into tactic_links (tactic_id, training_session_id) select id, 'd8000000-0000-4000-8000-000000000001' from tactics where name = 'Shared play' $$,
  '42501', null, 'coach of another team cannot attach plays to this session');
reset role;

select * from finish();
rollback;
