-- =============================================================================
-- 1700 Live match events (Phase 3, M3.1–M3.3) — docs/03-database.md §5.7
--  * match_roster: official roster, copied from the FINAL match plan at kick-off
--  * match_events: append-only, client-generated ids (offline-safe, idempotent),
--    "undo" = void (never delete)
--  * verification: only verified matches feed statistics; the final score is
--    derived from the event log
-- =============================================================================

create type public.team_side as enum ('own', 'opponent');
create type public.stats_status as enum ('not_tracked', 'in_progress', 'pending_review', 'verified');
create type public.match_event_type as enum ('shot', 'steal', 'turnover', 'exclusion', 'penalty_foul', 'timeout', 'substitution', 'goalkeeper_change');
create type public.shot_outcome as enum ('goal', 'saved', 'missed', 'blocked', 'post');
create type public.play_situation as enum ('even', 'man_up', 'man_down', 'counterattack', 'penalty');

alter table public.matches
  add column stats_status public.stats_status not null default 'not_tracked',
  add column tracking_level text not null default 'none' check (tracking_level in ('none', 'basic', 'full'));

-- -----------------------------------------------------------------------------
-- Match roster
-- -----------------------------------------------------------------------------
create table public.match_roster (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null default '00000000-0000-0000-0000-000000000000'::uuid references public.organizations (id) on delete restrict,
  team_season_id  uuid not null default '00000000-0000-0000-0000-000000000000'::uuid references public.team_seasons (id) on delete restrict,
  match_id        uuid not null references public.matches (id) on delete cascade,
  athlete_id      uuid not null references public.athletes (id) on delete restrict,
  cap_number      smallint not null check (cap_number between 1 and 99),
  is_starter      boolean not null default false,
  is_goalkeeper   boolean not null default false,
  unique (match_id, athlete_id),
  unique (match_id, cap_number)
);
create index on public.match_roster (athlete_id);
create index on public.match_roster (team_season_id);
create index on public.match_roster (organization_id);

create or replace function app.set_from_match()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select m.organization_id, m.team_season_id into new.organization_id, new.team_season_id
  from public.matches m where m.id = new.match_id;
  if new.organization_id is null then
    raise exception 'unknown match' using errcode = '23503';
  end if;
  return new;
end;
$$;
create trigger a0_set_from_match before insert or update on public.match_roster for each row execute function app.set_from_match();

-- Recorders: active head coach, assistant coach, analyst (or club admin).
create or replace function app.can_record_team_season(ts_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select app.is_org_admin(app.team_season_org(ts_id))
      or app.has_active_staff_role(ts_id, array['head_coach', 'assistant_coach', 'analyst']::public.staff_role[]);
$$;
-- Verification: active head coach or analyst (or club admin).
create or replace function app.can_verify_team_season(ts_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select app.is_org_admin(app.team_season_org(ts_id))
      or app.has_active_staff_role(ts_id, array['head_coach', 'analyst']::public.staff_role[]);
$$;
grant execute on function app.can_record_team_season, app.can_verify_team_season to authenticated;

alter table public.match_roster enable row level security;
create policy "read match roster" on public.match_roster for select to authenticated using (app.can_view_team_season(team_season_id));
-- Written only by start_live_match (security definer).

-- -----------------------------------------------------------------------------
-- Match events
-- -----------------------------------------------------------------------------
create table public.match_events (
  id                    uuid primary key,  -- generated on the device
  organization_id       uuid not null default '00000000-0000-0000-0000-000000000000'::uuid references public.organizations (id) on delete restrict,
  team_season_id        uuid not null default '00000000-0000-0000-0000-000000000000'::uuid references public.team_seasons (id) on delete restrict,
  match_id              uuid not null references public.matches (id) on delete cascade,
  period                smallint not null check (period between 1 and 9),
  clock_seconds         smallint check (clock_seconds between 0 and 1800),
  side                  public.team_side not null,
  type                  public.match_event_type not null,
  actor_athlete_id      uuid references public.athletes (id) on delete restrict,
  secondary_athlete_id  uuid references public.athletes (id) on delete restrict,
  goalkeeper_athlete_id uuid references public.athletes (id) on delete restrict,
  shot_outcome          public.shot_outcome,
  situation             public.play_situation,
  location_x            numeric(4,2) check (location_x between -20 and 20),
  location_y            numeric(4,2) check (location_y between -15 and 15),
  notes                 text check (length(notes) <= 300),
  device_id             text check (length(device_id) <= 64),
  client_created_at     timestamptz,
  recorded_by           uuid references public.profiles (id) default auth.uid(),
  created_at            timestamptz not null default now(),
  voided_at             timestamptz,
  voided_by             uuid references public.profiles (id),
  void_reason           text check (length(void_reason) <= 200),
  check ((type = 'shot') = (shot_outcome is not null)),
  check (side = 'own' or actor_athlete_id is null),
  check (type <> 'substitution' or (actor_athlete_id is not null and secondary_athlete_id is not null))
);
create index match_events_live on public.match_events (match_id, period, clock_seconds desc) where voided_at is null;
create index on public.match_events (team_season_id);
create index on public.match_events (organization_id);
create index on public.match_events (actor_athlete_id);
create index on public.match_events (secondary_athlete_id);
create index on public.match_events (goalkeeper_athlete_id);

create trigger a0_set_from_match before insert or update on public.match_events for each row execute function app.set_from_match();

-- Players referenced by an event must be on the match roster; nothing can be
-- recorded once the match is verified; the recorder is the session user.
create or replace function app.match_events_check()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_stats public.stats_status;
  a uuid;
begin
  select stats_status into v_stats from public.matches where id = new.match_id;
  if tg_op = 'INSERT' and v_stats = 'verified' then
    raise exception 'match statistics are verified; reopen them to make changes' using errcode = '42501';
  end if;
  foreach a in array array[new.actor_athlete_id, new.secondary_athlete_id, new.goalkeeper_athlete_id] loop
    if a is not null and not exists (select 1 from public.match_roster r where r.match_id = new.match_id and r.athlete_id = a) then
      raise exception 'athlete is not on the match roster' using errcode = '23514';
    end if;
  end loop;
  if tg_op = 'INSERT' then
    new.recorded_by := auth.uid();
    new.voided_at := null;
    new.voided_by := null;
  end if;
  return new;
end;
$$;
create trigger check_event before insert or update on public.match_events for each row execute function app.match_events_check();

alter table public.match_events enable row level security;
create policy "read match events" on public.match_events for select to authenticated using (app.can_view_team_season(team_season_id));
create policy "recorders insert events" on public.match_events for insert to authenticated with check (app.can_record_team_season(team_season_id));
-- No update/delete policies: voiding goes through void_match_event().

create trigger audit after insert or update on public.match_events for each row execute function app.audit_row();

-- -----------------------------------------------------------------------------
-- RPCs
-- -----------------------------------------------------------------------------
-- Kick-off: copy the FINAL plan into the official roster, mark the match live.
create or replace function public.start_live_match(p_match_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ts    uuid;
  v_stats public.stats_status;
  v_plan  uuid;
  v_count integer;
begin
  select team_season_id, stats_status into v_ts, v_stats from public.matches where id = p_match_id;
  if v_ts is null then
    raise exception 'match not found' using errcode = 'P0002';
  end if;
  if not app.can_record_team_season(v_ts) then
    raise exception 'not allowed to record this match' using errcode = '42501';
  end if;
  if v_stats = 'verified' then
    raise exception 'match statistics are verified' using errcode = '42501';
  end if;
  select id into v_plan from public.match_plans where match_id = p_match_id and status = 'final';
  if v_plan is null then
    raise exception 'no_final_plan' using errcode = 'P0001', hint = 'Finalise the match plan before starting live tracking.';
  end if;
  -- Keep the roster stable once events exist (players may be referenced).
  if not exists (select 1 from public.match_events where match_id = p_match_id) then
    delete from public.match_roster where match_id = p_match_id;
    insert into public.match_roster (match_id, athlete_id, cap_number, is_starter, is_goalkeeper)
    select p_match_id, athlete_id, cap_number, is_starter, is_goalkeeper
    from public.match_plan_players where match_plan_id = v_plan and cap_number is not null;
  end if;
  update public.matches
     set status = 'live', stats_status = 'in_progress', tracking_level = 'full'
   where id = p_match_id;
  select count(*) into v_count from public.match_roster where match_id = p_match_id;
  return v_count;
end;
$$;

create or replace function public.void_match_event(p_event_id uuid, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ts uuid;
  v_stats public.stats_status;
begin
  select e.team_season_id, m.stats_status into v_ts, v_stats
  from public.match_events e join public.matches m on m.id = e.match_id
  where e.id = p_event_id and e.voided_at is null;
  if v_ts is null then
    raise exception 'event not found or already voided' using errcode = 'P0002';
  end if;
  if not app.can_record_team_season(v_ts) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if v_stats = 'verified' then
    raise exception 'match statistics are verified; reopen them first' using errcode = '42501';
  end if;
  update public.match_events
     set voided_at = now(), voided_by = auth.uid(), void_reason = left(p_reason, 200)
   where id = p_event_id;
end;
$$;

-- Verify the event log: derive the score from it and lock it for statistics.
create or replace function public.verify_match_stats(p_match_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ts  uuid;
  v_own integer;
  v_opp integer;
  v_periods jsonb;
begin
  select team_season_id into v_ts from public.matches where id = p_match_id;
  if v_ts is null then
    raise exception 'match not found' using errcode = 'P0002';
  end if;
  if not app.can_verify_team_season(v_ts) then
    raise exception 'only the head coach or an analyst can verify statistics' using errcode = '42501';
  end if;
  select count(*) filter (where side = 'own'), count(*) filter (where side = 'opponent')
    into v_own, v_opp
  from public.match_events
  -- Score = goals in regular time and overtime (periods 1–8). Period 9 is the
  -- penalty shoot-out, shown separately in period_scores.
  where match_id = p_match_id and voided_at is null and type = 'shot' and shot_outcome = 'goal' and period <= 8;
  select coalesce(jsonb_agg(jsonb_build_object('p', period, 'own', own, 'opp', opp) order by period), '[]'::jsonb)
    into v_periods
  from (
    select period, count(*) filter (where side = 'own') as own, count(*) filter (where side = 'opponent') as opp
    from public.match_events
    where match_id = p_match_id and voided_at is null and type = 'shot' and shot_outcome = 'goal'
    group by period
  ) p;
  update public.matches
     set own_score = v_own, opponent_score = v_opp, period_scores = v_periods,
         status = 'finished', stats_status = 'verified'
   where id = p_match_id;
  insert into public.audit_log (organization_id, table_name, record_id, action, actor_id)
  select organization_id, 'matches', p_match_id::text, 'stats_verified', auth.uid() from public.matches where id = p_match_id;
  return jsonb_build_object('own', v_own, 'opponent', v_opp, 'periods', v_periods);
end;
$$;

create or replace function public.reopen_match_stats(p_match_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ts uuid;
begin
  select team_season_id into v_ts from public.matches where id = p_match_id and stats_status = 'verified';
  if v_ts is null then
    raise exception 'match is not verified' using errcode = 'P0002';
  end if;
  if not app.can_verify_team_season(v_ts) then
    raise exception 'only the head coach or an analyst can reopen statistics' using errcode = '42501';
  end if;
  update public.matches set stats_status = 'pending_review' where id = p_match_id;
  insert into public.audit_log (organization_id, table_name, record_id, action, actor_id)
  select organization_id, 'matches', p_match_id::text, 'stats_reopened', auth.uid() from public.matches where id = p_match_id;
end;
$$;

revoke all on function public.start_live_match, public.void_match_event, public.verify_match_stats, public.reopen_match_stats from public, anon;
grant execute on function public.start_live_match, public.void_match_event, public.verify_match_stats, public.reopen_match_stats to authenticated;
