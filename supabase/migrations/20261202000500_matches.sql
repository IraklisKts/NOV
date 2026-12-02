-- =============================================================================
-- 0500 Competitions (configurable rules), opponents, matches, basic match
-- preparation. See docs/03-database.md §5.7. No rule is hardcoded: roster
-- limits, periods, overtime, cap conventions and eligibility come from the
-- competition row.
-- =============================================================================

create table public.competitions (
  id                      uuid primary key default gen_random_uuid(),
  organization_id         uuid not null references public.organizations (id) on delete restrict,
  season_id               uuid not null references public.seasons (id) on delete restrict,
  name                    text not null check (length(trim(name)) between 1 and 120),
  level                   text not null check (level in ('domestic_league', 'domestic_cup', 'european', 'friendly', 'youth', 'tournament')),
  gender                  public.team_gender not null,
  birth_year_from         smallint check (birth_year_from between 1950 and 2100),
  birth_year_to           smallint check (birth_year_to between 1950 and 2100),
  roster_min              smallint not null check (roster_min between 7 and 30),
  roster_max              smallint not null check (roster_max between 7 and 30),
  field_players           smallint not null default 6 check (field_players between 3 and 6),
  periods                 smallint not null check (periods between 1 and 8),
  period_seconds          integer not null check (period_seconds between 60 and 1800),
  overtime_rule           public.overtime_rule not null,
  overtime_periods        smallint check (overtime_periods between 1 and 4),
  overtime_period_seconds integer check (overtime_period_seconds between 60 and 900),
  shootout_shooters       smallint check (shootout_shooters between 1 and 10),
  timeouts_per_team       smallint check (timeouts_per_team between 0 and 5),
  cap_number_min          smallint not null default 1 check (cap_number_min between 1 and 99),
  cap_number_max          smallint not null check (cap_number_max between 1 and 99),
  goalkeeper_caps         smallint[] not null default '{}',
  rules_notes             text check (length(rules_notes) <= 2000),
  archived_at             timestamptz,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  check (roster_max >= roster_min),
  check (roster_min >= field_players + 1),
  check (cap_number_max >= cap_number_min),
  check (cap_number_max - cap_number_min + 1 >= roster_max),
  check (birth_year_from is null or birth_year_to is null or birth_year_to >= birth_year_from),
  check ((overtime_rule in ('extra_periods', 'extra_periods_then_shootout')) = (overtime_periods is not null and overtime_period_seconds is not null)),
  check ((overtime_rule in ('penalty_shootout', 'extra_periods_then_shootout')) = (shootout_shooters is not null))
);
create index on public.competitions (organization_id, season_id);
create index on public.competitions (season_id);

create table public.opponents (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  club_name       text not null check (length(trim(club_name)) between 1 and 120),
  team_name       text check (length(team_name) <= 120),
  short_name      text check (length(short_name) <= 20),
  city            text check (length(city) <= 80),
  country         char(2) check (country ~ '^[A-Z]{2}$'),
  notes           text check (length(notes) <= 5000),
  archived_at     timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index on public.opponents (organization_id);

create table public.matches (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  team_season_id  uuid not null references public.team_seasons (id) on delete restrict,
  opponent_id     uuid not null references public.opponents (id) on delete restrict,
  competition_id  uuid not null references public.competitions (id) on delete restrict,
  round_label     text check (length(round_label) <= 60),
  starts_at       timestamptz not null,
  venue_id        uuid references public.venues (id) on delete set null,
  venue_text      text check (length(venue_text) <= 160),
  is_home         boolean not null,
  status          public.match_status not null default 'scheduled',
  own_score       smallint check (own_score between 0 and 99),
  opponent_score  smallint check (opponent_score between 0 and 99),
  period_scores   jsonb,
  notes           text check (length(notes) <= 5000),
  created_by      uuid references public.profiles (id) default auth.uid(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check ((own_score is null) = (opponent_score is null)),
  check (status = 'finished' or own_score is null or status = 'live'),
  check (period_scores is null or jsonb_typeof(period_scores) = 'array')
);
create index matches_team_season_time on public.matches (team_season_id, starts_at);
create index on public.matches (organization_id, starts_at);
create index on public.matches (opponent_id);
create index on public.matches (competition_id);
create index on public.matches (venue_id);

create table public.match_plans (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  team_season_id  uuid not null references public.team_seasons (id) on delete restrict,
  match_id        uuid not null references public.matches (id) on delete cascade,
  version_no      smallint not null default 1 check (version_no between 1 and 50),
  name            text check (length(name) <= 80),
  status          public.match_plan_status not null default 'draft',
  pre_match_notes text check (length(pre_match_notes) <= 10000),
  opponent_notes  text check (length(opponent_notes) <= 10000),
  finalized_at    timestamptz,
  finalized_by    uuid references public.profiles (id),
  created_by      uuid references public.profiles (id) default auth.uid(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (match_id, version_no)
);
create unique index match_plans_one_final on public.match_plans (match_id) where status = 'final';
create index on public.match_plans (team_season_id);
create index on public.match_plans (organization_id);

create table public.match_plan_players (
  match_plan_id   uuid not null references public.match_plans (id) on delete cascade,
  athlete_id      uuid not null references public.athletes (id) on delete restrict,
  organization_id uuid not null references public.organizations (id) on delete restrict,
  team_season_id  uuid not null references public.team_seasons (id) on delete restrict,
  cap_number      smallint check (cap_number between 1 and 99),
  is_starter      boolean not null default false,
  is_goalkeeper   boolean not null default false,
  note            text check (length(note) <= 500),
  primary key (match_plan_id, athlete_id),
  unique (match_plan_id, cap_number)
);
create index on public.match_plan_players (athlete_id);
create index on public.match_plan_players (team_season_id);
create index on public.match_plan_players (organization_id);

-- -----------------------------------------------------------------------------
-- Consistency
-- -----------------------------------------------------------------------------
create or replace function app.competitions_consistency()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select organization_id into new.organization_id from public.seasons where id = new.season_id;
  if new.organization_id is null then
    raise exception 'unknown season' using errcode = '23503';
  end if;
  return new;
end;
$$;
create trigger a0_consistency before insert or update on public.competitions
  for each row execute function app.competitions_consistency();

create or replace function app.matches_consistency()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select organization_id into new.organization_id from public.team_seasons where id = new.team_season_id;
  if new.organization_id is null then
    raise exception 'unknown team season' using errcode = '23503';
  end if;
  if not exists (select 1 from public.opponents o where o.id = new.opponent_id and o.organization_id = new.organization_id)
     or not exists (select 1 from public.competitions c where c.id = new.competition_id and c.organization_id = new.organization_id)
     or (new.venue_id is not null and not exists (select 1 from public.venues v where v.id = new.venue_id and v.organization_id = new.organization_id)) then
    raise exception 'opponent, competition and venue must belong to the same organisation' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger a0_consistency before insert or update on public.matches
  for each row execute function app.matches_consistency();

create or replace function app.match_plans_consistency()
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
  -- Only head coaches / admins may finalise or change a final plan.
  if (new.status = 'final' or (tg_op = 'UPDATE' and old.status = 'final'))
     and not app.can_manage_team_season(new.team_season_id) then
    raise exception 'only the head coach can finalise or change a final match plan' using errcode = '42501';
  end if;
  if new.status = 'final' and (tg_op = 'INSERT' or old.status <> 'final') then
    new.finalized_at := now();
    new.finalized_by := auth.uid();
  elsif new.status = 'draft' then
    new.finalized_at := null;
    new.finalized_by := null;
  end if;
  return new;
end;
$$;
create trigger a0_consistency before insert or update on public.match_plans
  for each row execute function app.match_plans_consistency();

create or replace function app.match_plan_players_consistency()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.match_plan_status;
begin
  select p.organization_id, p.team_season_id, p.status into new.organization_id, new.team_season_id, v_status
  from public.match_plans p where p.id = new.match_plan_id;
  if new.organization_id is null then
    raise exception 'unknown match plan' using errcode = '23503';
  end if;
  if v_status = 'final' then
    raise exception 'a final match plan cannot be changed; set it back to draft first' using errcode = '42501';
  end if;
  if not exists (select 1 from public.athletes a where a.id = new.athlete_id and a.organization_id = new.organization_id) then
    raise exception 'athlete belongs to another organisation' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger a0_consistency before insert or update on public.match_plan_players
  for each row execute function app.match_plan_players_consistency();

create trigger set_updated_at before update on public.competitions for each row execute function app.set_updated_at();
create trigger set_updated_at before update on public.opponents for each row execute function app.set_updated_at();
create trigger set_updated_at before update on public.matches for each row execute function app.set_updated_at();
create trigger set_updated_at before update on public.match_plans for each row execute function app.set_updated_at();
create trigger immutable_org before update on public.opponents for each row execute function app.prevent_organization_change();
create trigger immutable_org_b before update on public.competitions for each row execute function app.prevent_organization_change();
create trigger immutable_org_b before update on public.matches for each row execute function app.prevent_organization_change();

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.competitions enable row level security;
alter table public.opponents enable row level security;
alter table public.matches enable row level security;
alter table public.match_plans enable row level security;
alter table public.match_plan_players enable row level security;

-- Competitions: readable by members; managed by admins and active head coaches
create policy "members read competitions" on public.competitions for select to authenticated using (app.is_org_member(organization_id));
create policy "admins and head coaches insert competitions" on public.competitions for insert to authenticated
  with check (app.is_active_staff_in_org(organization_id, array['head_coach']::public.staff_role[]));
create policy "admins and head coaches update competitions" on public.competitions for update to authenticated
  using (app.is_active_staff_in_org(organization_id, array['head_coach']::public.staff_role[]))
  with check (app.is_active_staff_in_org(organization_id, array['head_coach']::public.staff_role[]));

-- Opponents: org-wide, any active staff may add and edit
create policy "members read opponents" on public.opponents for select to authenticated using (app.is_org_member(organization_id));
create policy "staff insert opponents" on public.opponents for insert to authenticated with check (app.is_active_staff_in_org(organization_id));
create policy "staff update opponents" on public.opponents for update to authenticated
  using (app.is_active_staff_in_org(organization_id)) with check (app.is_active_staff_in_org(organization_id));

-- Matches: head coach/admin create & edit; assistants and analysts may update results only (enforced in app.match_result_guard)
create policy "read matches" on public.matches for select to authenticated using (app.can_view_team_season(team_season_id));
create policy "managers insert matches" on public.matches for insert to authenticated with check (app.can_manage_team_season(team_season_id));
create policy "staff update matches" on public.matches for update to authenticated
  using (app.has_active_staff_role(team_season_id, array['head_coach', 'assistant_coach', 'analyst']::public.staff_role[]) or app.can_manage_team_season(team_season_id))
  with check (app.has_active_staff_role(team_season_id, array['head_coach', 'assistant_coach', 'analyst']::public.staff_role[]) or app.can_manage_team_season(team_season_id));

create or replace function app.match_result_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if app.can_manage_team_season(old.team_season_id) then
    return new;
  end if;
  -- Non-managers may only change the result fields and status.
  if (new.team_season_id, new.opponent_id, new.competition_id, new.round_label, new.starts_at, new.venue_id, new.venue_text, new.is_home, new.notes)
     is distinct from
     (old.team_season_id, old.opponent_id, old.competition_id, old.round_label, old.starts_at, old.venue_id, old.venue_text, old.is_home, old.notes) then
    raise exception 'only the head coach can change match details' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger result_guard before update on public.matches
  for each row execute function app.match_result_guard();

create policy "read match plans" on public.match_plans for select to authenticated using (app.can_view_team_season(team_season_id));
create policy "coaches insert match plans" on public.match_plans for insert to authenticated with check (app.can_coach_team_season(team_season_id));
create policy "coaches update match plans" on public.match_plans for update to authenticated
  using (app.can_coach_team_season(team_season_id)) with check (app.can_coach_team_season(team_season_id));
create policy "managers delete match plans" on public.match_plans for delete to authenticated using (app.can_manage_team_season(team_season_id));

create policy "read match plan players" on public.match_plan_players for select to authenticated using (app.can_view_team_season(team_season_id));
create policy "coaches insert match plan players" on public.match_plan_players for insert to authenticated with check (app.can_coach_team_season(team_season_id));
create policy "coaches update match plan players" on public.match_plan_players for update to authenticated
  using (app.can_coach_team_season(team_season_id)) with check (app.can_coach_team_season(team_season_id));
create policy "coaches delete match plan players" on public.match_plan_players for delete to authenticated using (app.can_coach_team_season(team_season_id));

-- -----------------------------------------------------------------------------
-- Match plan validation. Returns {"errors": [...], "warnings": [...]}, each item
-- {"code": "...", ...params} so the UI can translate messages.
-- security invoker: only reads what the caller may read.
-- -----------------------------------------------------------------------------
create or replace function public.validate_match_plan(p_plan_id uuid)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_plan     public.match_plans;
  v_match    public.matches;
  v_comp     public.competitions;
  v_tz       text;
  v_date     date;
  v_errors   jsonb := '[]'::jsonb;
  v_warnings jsonb := '[]'::jsonb;
  v_count    integer;
  v_starters integer;
  v_start_gk integer;
  v_gk_total integer;
  r          record;
begin
  select * into v_plan from public.match_plans where id = p_plan_id;
  if not found then
    raise exception 'match plan not found' using errcode = 'P0002';
  end if;
  select * into v_match from public.matches where id = v_plan.match_id;
  select * into v_comp from public.competitions where id = v_match.competition_id;
  select o.timezone into v_tz from public.organizations o where o.id = v_match.organization_id;
  v_date := (v_match.starts_at at time zone v_tz)::date;

  select count(*), count(*) filter (where is_starter), count(*) filter (where is_starter and is_goalkeeper),
         count(*) filter (where is_goalkeeper)
    into v_count, v_starters, v_start_gk, v_gk_total
  from public.match_plan_players where match_plan_id = p_plan_id;

  if v_count < v_comp.roster_min then
    v_errors := v_errors || jsonb_build_object('code', 'roster_too_small', 'count', v_count, 'min', v_comp.roster_min);
  end if;
  if v_count > v_comp.roster_max then
    v_errors := v_errors || jsonb_build_object('code', 'roster_too_large', 'count', v_count, 'max', v_comp.roster_max);
  end if;
  if v_start_gk <> 1 then
    v_errors := v_errors || jsonb_build_object('code', 'starting_goalkeeper_count', 'count', v_start_gk);
  end if;
  if v_starters - v_start_gk <> v_comp.field_players then
    v_errors := v_errors || jsonb_build_object('code', 'starting_field_players_count', 'count', v_starters - v_start_gk, 'required', v_comp.field_players);
  end if;
  if v_gk_total - v_start_gk = 0 then
    v_warnings := v_warnings || jsonb_build_object('code', 'no_reserve_goalkeeper');
  end if;

  for r in
    select p.athlete_id, p.cap_number, p.is_goalkeeper, a.first_name, a.last_name, a.status, a.date_of_birth, a.archived_at,
           exists (
             select 1 from public.athlete_team_assignments ata
             where ata.athlete_id = p.athlete_id and ata.team_season_id = v_plan.team_season_id
               and ata.starts_on <= v_date and (ata.ends_on is null or ata.ends_on >= v_date)
           ) as on_roster
    from public.match_plan_players p
    join public.athletes a on a.id = p.athlete_id
    where p.match_plan_id = p_plan_id
  loop
    if r.cap_number is null then
      v_errors := v_errors || jsonb_build_object('code', 'cap_missing', 'athlete', r.first_name || ' ' || r.last_name);
    elsif r.cap_number < v_comp.cap_number_min or r.cap_number > v_comp.cap_number_max then
      v_errors := v_errors || jsonb_build_object('code', 'cap_out_of_range', 'athlete', r.first_name || ' ' || r.last_name,
                                                  'cap', r.cap_number, 'min', v_comp.cap_number_min, 'max', v_comp.cap_number_max);
    elsif r.is_goalkeeper and cardinality(v_comp.goalkeeper_caps) > 0 and not (r.cap_number = any (v_comp.goalkeeper_caps)) then
      v_warnings := v_warnings || jsonb_build_object('code', 'goalkeeper_cap_convention', 'athlete', r.first_name || ' ' || r.last_name,
                                                      'cap', r.cap_number, 'caps', to_jsonb(v_comp.goalkeeper_caps));
    end if;
    if not r.on_roster then
      v_errors := v_errors || jsonb_build_object('code', 'not_on_team_roster', 'athlete', r.first_name || ' ' || r.last_name);
    end if;
    if r.archived_at is not null or r.status in ('inactive', 'left_club') then
      v_errors := v_errors || jsonb_build_object('code', 'athlete_not_available', 'athlete', r.first_name || ' ' || r.last_name, 'status', r.status);
    elsif r.status = 'injured' then
      v_warnings := v_warnings || jsonb_build_object('code', 'athlete_injured', 'athlete', r.first_name || ' ' || r.last_name);
    end if;
    if (v_comp.birth_year_from is not null and extract(year from r.date_of_birth) < v_comp.birth_year_from)
       or (v_comp.birth_year_to is not null and extract(year from r.date_of_birth) > v_comp.birth_year_to) then
      v_warnings := v_warnings || jsonb_build_object('code', 'outside_birth_years', 'athlete', r.first_name || ' ' || r.last_name,
                                                      'from', v_comp.birth_year_from, 'to', v_comp.birth_year_to);
    end if;
  end loop;

  return jsonb_build_object('errors', v_errors, 'warnings', v_warnings);
end;
$$;
revoke all on function public.validate_match_plan from public, anon;
grant execute on function public.validate_match_plan to authenticated;

-- -----------------------------------------------------------------------------
-- Save the (single, Phase 1) plan of a match atomically: plan fields + players.
-- p_players: [{"athlete_id": uuid, "cap_number": int|null, "is_starter": bool, "is_goalkeeper": bool}]
-- Saving always stores a draft; finalise separately.
-- -----------------------------------------------------------------------------
create or replace function public.save_match_plan(
  p_match_id        uuid,
  p_pre_match_notes text,
  p_opponent_notes  text,
  p_players         jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_plan_id uuid;
  v_status  public.match_plan_status;
begin
  if jsonb_typeof(p_players) <> 'array' then
    raise exception 'players must be an array' using errcode = '22023';
  end if;

  select id, status into v_plan_id, v_status from public.match_plans where match_id = p_match_id and version_no = 1;

  if v_plan_id is null then
    v_plan_id := gen_random_uuid();
    insert into public.match_plans (id, match_id, version_no, pre_match_notes, opponent_notes, organization_id, team_season_id)
    select v_plan_id, p_match_id, 1, p_pre_match_notes, p_opponent_notes, m.organization_id, m.team_season_id
    from public.matches m where m.id = p_match_id;
    if not found then
      raise exception 'match not found' using errcode = 'P0002';
    end if;
  else
    if v_status = 'final' then
      raise exception 'plan is final; reopen it as draft before editing' using errcode = '42501';
    end if;
    update public.match_plans
       set pre_match_notes = p_pre_match_notes, opponent_notes = p_opponent_notes
     where id = v_plan_id;
  end if;

  delete from public.match_plan_players where match_plan_id = v_plan_id;

  insert into public.match_plan_players (match_plan_id, athlete_id, cap_number, is_starter, is_goalkeeper, organization_id, team_season_id)
  select v_plan_id,
         (x ->> 'athlete_id')::uuid,
         nullif(x ->> 'cap_number', '')::smallint,
         coalesce((x ->> 'is_starter')::boolean, false),
         coalesce((x ->> 'is_goalkeeper')::boolean, false),
         mp.organization_id, mp.team_season_id
  from jsonb_array_elements(p_players) as x
  cross join public.match_plans mp
  where mp.id = v_plan_id;

  return v_plan_id;
end;
$$;
revoke all on function public.save_match_plan from public, anon;
grant execute on function public.save_match_plan to authenticated;

create or replace function public.finalize_match_plan(p_plan_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_result jsonb;
  v_ts     uuid;
begin
  select team_season_id into v_ts from public.match_plans where id = p_plan_id;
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
  update public.match_plans set status = 'final' where id = p_plan_id;
  if not found then
    raise exception 'match plan not found or not editable' using errcode = '42501';
  end if;
  return jsonb_build_object('finalized', true) || v_result;
end;
$$;
revoke all on function public.finalize_match_plan from public, anon;
grant execute on function public.finalize_match_plan to authenticated;

create or replace function public.reopen_match_plan(p_plan_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.match_plans set status = 'draft' where id = p_plan_id and status = 'final';
  if not found then
    raise exception 'match plan not found or not final' using errcode = 'P0002';
  end if;
end;
$$;
revoke all on function public.reopen_match_plan from public, anon;
grant execute on function public.reopen_match_plan to authenticated;

grant execute on all functions in schema app to authenticated;
