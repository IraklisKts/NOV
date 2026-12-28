-- =============================================================================
-- Swum sets of a training session: rounds × repetitions × distance.
--
-- Coaches record what the team actually swam, the way it is written at the pool
-- (e.g. 3 × (4 × 100 m), Z3). The metres are computed by the database, so weekly
-- and monthly totals always agree with the sets. Team level only: no athlete data.
-- Same access as the session plan (session_blocks): staff who see the team season
-- read, its coaches write.
-- =============================================================================

create table public.session_swim_sets (
  id              uuid primary key default gen_random_uuid(),
  session_id      uuid not null references public.training_sessions (id) on delete cascade,
  organization_id uuid not null default '00000000-0000-0000-0000-000000000000'::uuid references public.organizations (id) on delete restrict,
  team_season_id  uuid not null default '00000000-0000-0000-0000-000000000000'::uuid references public.team_seasons (id) on delete restrict,
  position        smallint not null check (position between 0 and 99),
  rounds          smallint not null default 1 check (rounds between 1 and 20),
  reps            smallint not null check (reps between 1 and 100),
  -- metres of one repetition
  distance        smallint not null check (distance between 5 and 2000),
  zone            text check (zone in ('Z1', 'Z2', 'Z3', 'Z4', 'Z5')),
  variant         text not null default 'free' check (variant in (
                    'free', 'head_up', 'legs', 'mixed', 'ball', 'descend', 'start', 'counter', 'easy', 'paddles', 'heavy_ball')),
  metres          integer not null generated always as (rounds::integer * reps::integer * distance::integer) stored,
  created_at      timestamptz not null default now(),
  unique (session_id, position)
);
create index on public.session_swim_sets (team_season_id);
create index on public.session_swim_sets (organization_id);

-- organisation and team season always come from the session
create trigger a0_set_from_session before insert or update on public.session_swim_sets
  for each row execute function app.set_from_session();

alter table public.session_swim_sets enable row level security;
create policy "read swum sets" on public.session_swim_sets for select to authenticated
  using (app.can_view_team_season(team_season_id));
create policy "coaches insert swum sets" on public.session_swim_sets for insert to authenticated
  with check (app.can_coach_team_season(team_season_id));
create policy "coaches update swum sets" on public.session_swim_sets for update to authenticated
  using (app.can_coach_team_season(team_season_id)) with check (app.can_coach_team_season(team_season_id));
create policy "coaches delete swum sets" on public.session_swim_sets for delete to authenticated
  using (app.can_coach_team_season(team_season_id));

/** Replaces the swum sets of a session in one step; returns the total metres. */
create or replace function public.save_session_swim_sets(p_session_id uuid, p_sets jsonb)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_metres integer;
begin
  if jsonb_typeof(p_sets) <> 'array' or jsonb_array_length(p_sets) > 40 then
    raise exception 'sets must be an array of at most 40 items' using errcode = '22023';
  end if;
  if not exists (select 1 from public.training_sessions s where s.id = p_session_id and app.can_coach_team_season(s.team_season_id)) then
    raise exception 'not allowed to record this session' using errcode = '42501';
  end if;
  delete from public.session_swim_sets where session_id = p_session_id;
  insert into public.session_swim_sets (session_id, position, rounds, reps, distance, zone, variant)
  select p_session_id, (x.ord - 1)::smallint, coalesce((x.value ->> 'rounds')::smallint, 1::smallint),
         (x.value ->> 'reps')::smallint, (x.value ->> 'distance')::smallint,
         nullif(x.value ->> 'zone', ''), coalesce(nullif(x.value ->> 'variant', ''), 'free')
  from jsonb_array_elements(p_sets) with ordinality as x(value, ord);
  select coalesce(sum(metres), 0)::integer into v_metres from public.session_swim_sets where session_id = p_session_id;
  return v_metres;
end;
$$;
revoke all on function public.save_session_swim_sets(uuid, jsonb) from public, anon;
grant execute on function public.save_session_swim_sets(uuid, jsonb) to authenticated;
