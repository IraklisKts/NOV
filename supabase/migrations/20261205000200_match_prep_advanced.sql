-- =============================================================================
-- 1600 Advanced match preparation (Phase 2, M2.5)
--  * tactic_links: attach plays to a match plan (version) or a training session
--  * match plan versions: create a version (copy), save a specific version,
--    finalising one version demotes any other final version of the match
-- =============================================================================

create table public.tactic_links (
  id                  uuid primary key default gen_random_uuid(),
  organization_id     uuid not null default '00000000-0000-0000-0000-000000000000'::uuid references public.organizations (id) on delete restrict,
  team_season_id      uuid not null default '00000000-0000-0000-0000-000000000000'::uuid references public.team_seasons (id) on delete restrict,
  tactic_id           uuid not null references public.tactics (id) on delete cascade,
  match_plan_id       uuid references public.match_plans (id) on delete cascade,
  training_session_id uuid references public.training_sessions (id) on delete cascade,
  note                text check (length(note) <= 300),
  created_by          uuid references public.profiles (id) default auth.uid(),
  created_at          timestamptz not null default now(),
  check ((match_plan_id is null) <> (training_session_id is null))
);
create unique index tactic_links_plan_unique on public.tactic_links (match_plan_id, tactic_id) where match_plan_id is not null;
create unique index tactic_links_session_unique on public.tactic_links (training_session_id, tactic_id) where training_session_id is not null;
create index on public.tactic_links (tactic_id);
create index on public.tactic_links (team_season_id);
create index on public.tactic_links (organization_id);
create index on public.tactic_links (training_session_id);

create or replace function app.tactic_links_consistency()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.match_plan_id is not null then
    select organization_id, team_season_id into new.organization_id, new.team_season_id from public.match_plans where id = new.match_plan_id;
  else
    select organization_id, team_season_id into new.organization_id, new.team_season_id from public.training_sessions where id = new.training_session_id;
  end if;
  if new.organization_id is null then
    raise exception 'unknown match plan or session' using errcode = '23503';
  end if;
  if not exists (select 1 from public.tactics t where t.id = new.tactic_id and t.organization_id = new.organization_id) then
    raise exception 'play belongs to another organisation' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger a0_consistency before insert or update on public.tactic_links
  for each row execute function app.tactic_links_consistency();

alter table public.tactic_links enable row level security;
-- Visible to staff of the team season who can also see the play itself.
create policy "read links" on public.tactic_links for select to authenticated
  using (app.can_view_team_season(team_season_id) and app.can_view_tactic(tactic_id));
create policy "coaches attach visible plays" on public.tactic_links for insert to authenticated
  with check (app.can_coach_team_season(team_season_id) and app.can_view_tactic(tactic_id));
create policy "coaches detach plays" on public.tactic_links for delete to authenticated
  using (app.can_coach_team_season(team_season_id));

-- -----------------------------------------------------------------------------
-- Match plan versions
-- -----------------------------------------------------------------------------
-- Creates the next version of a match's plan, optionally copying another version
-- (players, notes, attached plays). Returns the new plan id.
create or replace function public.create_match_plan_version(p_match_id uuid, p_from_plan_id uuid default null, p_name text default null)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id      uuid := gen_random_uuid();
  v_version smallint;
  v_src     public.match_plans;
begin
  if p_from_plan_id is not null then
    select * into v_src from public.match_plans where id = p_from_plan_id and match_id = p_match_id;
    if not found then
      raise exception 'source plan not found' using errcode = 'P0002';
    end if;
  end if;
  select coalesce(max(version_no), 0) + 1 into v_version from public.match_plans where match_id = p_match_id;

  insert into public.match_plans (id, match_id, version_no, name, pre_match_notes, opponent_notes, status)
  values (v_id, p_match_id, v_version, nullif(trim(coalesce(p_name, '')), ''), v_src.pre_match_notes, v_src.opponent_notes, 'draft');

  if p_from_plan_id is not null then
    insert into public.match_plan_players (match_plan_id, athlete_id, cap_number, is_starter, is_goalkeeper, note)
    select v_id, athlete_id, cap_number, is_starter, is_goalkeeper, note from public.match_plan_players where match_plan_id = p_from_plan_id;
    insert into public.tactic_links (tactic_id, match_plan_id, note)
    select tactic_id, v_id, note from public.tactic_links where match_plan_id = p_from_plan_id;
  end if;
  return v_id;
end;
$$;

-- Saves one specific version (draft): name, notes and players.
create or replace function public.save_match_plan_version(
  p_plan_id uuid, p_name text, p_pre_match_notes text, p_opponent_notes text, p_players jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_status public.match_plan_status;
begin
  if jsonb_typeof(p_players) <> 'array' then
    raise exception 'players must be an array' using errcode = '22023';
  end if;
  select status into v_status from public.match_plans where id = p_plan_id;
  if not found then
    raise exception 'match plan not found' using errcode = 'P0002';
  end if;
  if v_status = 'final' then
    raise exception 'plan is final; reopen it as draft before editing' using errcode = '42501';
  end if;
  update public.match_plans
     set name = nullif(trim(coalesce(p_name, '')), ''), pre_match_notes = p_pre_match_notes, opponent_notes = p_opponent_notes
   where id = p_plan_id;
  if not found then
    raise exception 'match plan not editable' using errcode = '42501';
  end if;
  delete from public.match_plan_players where match_plan_id = p_plan_id;
  insert into public.match_plan_players (match_plan_id, athlete_id, cap_number, is_starter, is_goalkeeper)
  select p_plan_id, (x ->> 'athlete_id')::uuid, nullif(x ->> 'cap_number', '')::smallint,
         coalesce((x ->> 'is_starter')::boolean, false), coalesce((x ->> 'is_goalkeeper')::boolean, false)
  from jsonb_array_elements(p_players) as x;
  return p_plan_id;
end;
$$;

-- Finalising a version demotes any other final version of the same match.
create or replace function public.finalize_match_plan(p_plan_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_result jsonb;
  v_ts     uuid;
  v_match  uuid;
begin
  select team_season_id, match_id into v_ts, v_match from public.match_plans where id = p_plan_id;
  if v_ts is null then
    raise exception 'match plan not found' using errcode = 'P0002';
  end if;
  if not app.can_manage_team_season(v_ts) then
    raise exception 'only the head coach can finalise a match plan' using errcode = '42501';
  end if;
  v_result := public.validate_match_plan(p_plan_id);
  if jsonb_array_length(v_result -> 'errors') > 0 then
    return jsonb_build_object('finalized', false) || v_result;
  end if;
  update public.match_plans set status = 'draft' where match_id = v_match and id <> p_plan_id and status = 'final';
  update public.match_plans set status = 'final' where id = p_plan_id;
  return jsonb_build_object('finalized', true) || v_result;
end;
$$;

revoke all on function public.create_match_plan_version, public.save_match_plan_version from public, anon;
grant execute on function public.create_match_plan_version, public.save_match_plan_version to authenticated;
