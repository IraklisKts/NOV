-- Live match events: kick-off, roster rule, idempotency, void, verification.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(14);

insert into auth.users (instance_id, id, aud, role, email) values
  ('00000000-0000-0000-0000-000000000000', 'b9000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'ev.head@example.test'),
  ('00000000-0000-0000-0000-000000000000', 'b9000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'ev.asst@example.test'),
  ('00000000-0000-0000-0000-000000000000', 'b9000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 'ev.head2@example.test');
insert into organizations (id, name, short_name, slug) values ('a9000000-0000-4000-8000-000000000001', 'Ev', 'E', 'test-ev');
insert into departments (id, organization_id, name) values ('a9000000-0000-4000-8000-000000000002', 'a9000000-0000-4000-8000-000000000001', 'WP');
insert into organization_members (organization_id, user_id, role) values
  ('a9000000-0000-4000-8000-000000000001', 'b9000000-0000-4000-8000-000000000002', 'member'),
  ('a9000000-0000-4000-8000-000000000001', 'b9000000-0000-4000-8000-000000000003', 'member'),
  ('a9000000-0000-4000-8000-000000000001', 'b9000000-0000-4000-8000-000000000004', 'member');
insert into seasons (id, organization_id, name, starts_on, ends_on, status) values
  ('a9000000-0000-4000-8000-000000000003', 'a9000000-0000-4000-8000-000000000001', 's', current_date - 10, current_date + 300, 'active');
insert into age_groups (id, organization_id, code, name_el, name_en, gender_scope) values
  ('a9000000-0000-4000-8000-000000000004', 'a9000000-0000-4000-8000-000000000001', 'G', 'Γ', 'G', 'female');
insert into teams (id, organization_id, department_id, name, short_name, gender, age_group_id) values
  ('a9000000-0000-4000-8000-000000000005', 'a9000000-0000-4000-8000-000000000001', 'a9000000-0000-4000-8000-000000000002', 'T1', 'T1', 'female', 'a9000000-0000-4000-8000-000000000004'),
  ('a9000000-0000-4000-8000-000000000015', 'a9000000-0000-4000-8000-000000000001', 'a9000000-0000-4000-8000-000000000002', 'T2', 'T2', 'female', 'a9000000-0000-4000-8000-000000000004');
insert into team_seasons (id, team_id, season_id, organization_id) values
  ('a9000000-0000-4000-8000-000000000006', 'a9000000-0000-4000-8000-000000000005', 'a9000000-0000-4000-8000-000000000003', 'a9000000-0000-4000-8000-000000000001'),
  ('a9000000-0000-4000-8000-000000000016', 'a9000000-0000-4000-8000-000000000015', 'a9000000-0000-4000-8000-000000000003', 'a9000000-0000-4000-8000-000000000001');
insert into team_staff (team_season_id, user_id, role) values
  ('a9000000-0000-4000-8000-000000000006', 'b9000000-0000-4000-8000-000000000002', 'head_coach'),
  ('a9000000-0000-4000-8000-000000000006', 'b9000000-0000-4000-8000-000000000003', 'assistant_coach'),
  ('a9000000-0000-4000-8000-000000000016', 'b9000000-0000-4000-8000-000000000004', 'head_coach');
insert into athletes (id, organization_id, first_name, last_name, date_of_birth, position)
select ('c9000000-0000-4000-8000-0000000000' || (10 + g))::uuid, 'a9000000-0000-4000-8000-000000000001', 'Π', g::text, '2010-06-01',
       case when g in (1, 8) then 'goalkeeper'::playing_position else 'driver' end
from generate_series(1, 9) g;
insert into athlete_team_assignments (athlete_id, team_season_id, starts_on)
select ('c9000000-0000-4000-8000-0000000000' || (10 + g))::uuid, 'a9000000-0000-4000-8000-000000000006', current_date - 10 from generate_series(1, 9) g;
insert into competitions (id, organization_id, season_id, name, level, gender, roster_min, roster_max, periods, period_seconds, overtime_rule, cap_number_min, cap_number_max, goalkeeper_caps)
values ('e9000000-0000-4000-8000-000000000001', 'a9000000-0000-4000-8000-000000000001', 'a9000000-0000-4000-8000-000000000003', 'L', 'youth', 'female', 7, 13, 4, 420, 'none', 1, 15, '{1,13}');
insert into opponents (id, organization_id, club_name) values ('e9000000-0000-4000-8000-000000000002', 'a9000000-0000-4000-8000-000000000001', 'Opp');
insert into matches (id, team_season_id, opponent_id, competition_id, starts_at, is_home) values
  ('e9000000-0000-4000-8000-000000000003', 'a9000000-0000-4000-8000-000000000006', 'e9000000-0000-4000-8000-000000000002', 'e9000000-0000-4000-8000-000000000001', now(), true);

select set_config('request.jwt.claims', '{"sub":"b9000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
set local role authenticated;
select throws_ok($$ select start_live_match('e9000000-0000-4000-8000-000000000003') $$, 'P0001', 'no_final_plan', 'kick-off needs a final plan');
-- valid plan: athletes 1..8 (1 starting GK, 8 reserve GK), caps 1..7 + 13
select save_match_plan('e9000000-0000-4000-8000-000000000003', '', '',
  (select jsonb_agg(jsonb_build_object('athlete_id', ('c9000000-0000-4000-8000-0000000000' || (10 + g))::text,
     'cap_number', case when g = 8 then 13 else g end, 'is_starter', g <= 7, 'is_goalkeeper', g in (1, 8))) from generate_series(1, 8) g));
select is((finalize_match_plan((select id from match_plans)) ->> 'finalized')::boolean, true, 'plan finalised');
select is(start_live_match('e9000000-0000-4000-8000-000000000003'), 8, 'kick-off copies 8 players to the match roster');
reset role;

select set_config('request.jwt.claims', '{"sub":"b9000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
set local role authenticated;
select lives_ok($$ insert into match_events (id, match_id, period, side, type, actor_athlete_id, secondary_athlete_id, shot_outcome, situation)
  values ('f9000000-0000-4000-8000-000000000001', 'e9000000-0000-4000-8000-000000000003', 1, 'own', 'shot', 'c9000000-0000-4000-8000-000000000012', 'c9000000-0000-4000-8000-000000000013', 'goal', 'even') $$,
  'assistant records a goal with an assist');
select lives_ok($$ insert into match_events (id, match_id, period, side, type, actor_athlete_id, shot_outcome)
  values ('f9000000-0000-4000-8000-000000000001', 'e9000000-0000-4000-8000-000000000003', 1, 'own', 'shot', 'c9000000-0000-4000-8000-000000000012', 'goal')
  on conflict (id) do nothing $$, 're-sending the same event (offline retry) is harmless');
select is((select count(*) from match_events), 1::bigint, 'still one event');
select throws_ok($$ insert into match_events (id, match_id, period, side, type, actor_athlete_id) values
  (gen_random_uuid(), 'e9000000-0000-4000-8000-000000000003', 1, 'own', 'steal', 'c9000000-0000-4000-8000-000000000019') $$,
  '23514', null, 'players not on the match roster are rejected');
insert into match_events (id, match_id, period, side, type, goalkeeper_athlete_id, shot_outcome) values
  ('f9000000-0000-4000-8000-000000000002', 'e9000000-0000-4000-8000-000000000003', 2, 'opponent', 'shot', 'c9000000-0000-4000-8000-000000000011', 'goal'),
  ('f9000000-0000-4000-8000-000000000003', 'e9000000-0000-4000-8000-000000000003', 2, 'opponent', 'shot', 'c9000000-0000-4000-8000-000000000011', 'goal');
select lives_ok($$ select void_match_event('f9000000-0000-4000-8000-000000000003', 'wrong team') $$, 'assistant voids a mistaken event');
select throws_ok($$ select verify_match_stats('e9000000-0000-4000-8000-000000000003') $$, '42501', null, 'assistant cannot verify statistics');
reset role;

select set_config('request.jwt.claims', '{"sub":"b9000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
set local role authenticated;
select throws_ok($$ insert into match_events (id, match_id, period, side, type) values
  (gen_random_uuid(), 'e9000000-0000-4000-8000-000000000003', 1, 'opponent', 'timeout') $$, '42501', null, 'coach of another team cannot record');
reset role;

select set_config('request.jwt.claims', '{"sub":"b9000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
set local role authenticated;
select is(verify_match_stats('e9000000-0000-4000-8000-000000000003') - 'periods', '{"own": 1, "opponent": 1}'::jsonb,
  'verification derives the score from non-voided goals');
select results_eq($$ select status::text, stats_status::text, own_score::int, opponent_score::int from matches $$,
  $$ values ('finished', 'verified', 1, 1) $$, 'match finished and verified');
select throws_ok($$ insert into match_events (id, match_id, period, side, type) values
  (gen_random_uuid(), 'e9000000-0000-4000-8000-000000000003', 4, 'opponent', 'timeout') $$, '42501', null, 'verified matches are locked');
select lives_ok($$ select reopen_match_stats('e9000000-0000-4000-8000-000000000003') $$, 'head coach reopens statistics for corrections');
reset role;

select * from finish();
rollback;
