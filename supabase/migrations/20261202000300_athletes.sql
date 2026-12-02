-- =============================================================================
-- 0300 Athletes & roster assignments
-- Data minimisation (pilot): only name, surname, date of birth, position,
-- cap number, status, team/season assignment. Photo column exists but uploads
-- are disabled by organizations.settings.athlete_photos_enabled = false.
-- Contacts, guardians, consents and per-athlete notes are NOT created here.
-- =============================================================================

create table public.athletes (
  id                 uuid primary key default gen_random_uuid(),
  organization_id    uuid not null references public.organizations (id) on delete restrict,
  first_name         text not null check (length(trim(first_name)) between 1 and 80),
  last_name          text not null check (length(trim(last_name)) between 1 and 80),
  date_of_birth      date not null check (date_of_birth > date '1940-01-01'),
  position           public.playing_position not null,
  default_cap_number smallint check (default_cap_number between 1 and 99),
  status             public.athlete_status not null default 'active',
  photo_path         text,
  search_text        text generated always as (app.normalize_search(first_name || ' ' || last_name)) stored,
  archived_at        timestamptz,
  archived_by        uuid references public.profiles (id),
  created_by         uuid references public.profiles (id) default auth.uid(),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index on public.athletes (organization_id);
create index athletes_search_trgm on public.athletes using gin (search_text extensions.gin_trgm_ops);

create table public.athlete_team_assignments (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  athlete_id      uuid not null references public.athletes (id) on delete restrict,
  team_season_id  uuid not null references public.team_seasons (id) on delete restrict,
  roster_role     public.roster_role not null default 'regular',
  cap_number      smallint check (cap_number between 1 and 99),
  starts_on       date not null default current_date,
  ends_on         date,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (ends_on is null or ends_on >= starts_on)
);
create unique index assignments_one_open_per_team_season
  on public.athlete_team_assignments (athlete_id, team_season_id) where ends_on is null;
create index assignments_team_season_open on public.athlete_team_assignments (team_season_id) where ends_on is null;
create index on public.athlete_team_assignments (athlete_id);
create index on public.athlete_team_assignments (organization_id);

-- -----------------------------------------------------------------------------
-- Helpers
-- -----------------------------------------------------------------------------
create or replace function app.can_view_athlete(a_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.athletes a
    where a.id = a_id and app.is_org_admin(a.organization_id)
  ) or exists (
    select 1 from public.athlete_team_assignments ata
    where ata.athlete_id = a_id and app.can_view_team_season(ata.team_season_id)
  );
$$;

-- Edit core fields: admins, or an active head coach of a team season the athlete is currently on.
create or replace function app.can_edit_athlete(a_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.athletes a
    where a.id = a_id and app.is_org_admin(a.organization_id)
  ) or exists (
    select 1 from public.athlete_team_assignments ata
    where ata.athlete_id = a_id
      and ata.ends_on is null
      and app.has_active_staff_role(ata.team_season_id, array['head_coach']::public.staff_role[])
  );
$$;

-- -----------------------------------------------------------------------------
-- Triggers
-- -----------------------------------------------------------------------------
-- Only org admins may archive / unarchive (confirmed decision Q8).
create or replace function app.athletes_archive_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.archived_at is distinct from old.archived_at then
    if not app.is_org_admin(new.organization_id) then
      raise exception 'only club admins can archive athletes' using errcode = '42501';
    end if;
    new.archived_by := case when new.archived_at is null then null else auth.uid() end;
  end if;
  -- photo_path can only be set when the organisation has enabled photos
  if new.photo_path is distinct from old.photo_path and new.photo_path is not null and not coalesce(
    (select (o.settings ->> 'athlete_photos_enabled')::boolean from public.organizations o where o.id = new.organization_id), false
  ) then
    raise exception 'athlete photos are disabled for this organisation' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger archive_guard before update on public.athletes
  for each row execute function app.athletes_archive_guard();

create or replace function app.athletes_insert_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.photo_path is not null then
    raise exception 'photo must be uploaded after creation, when enabled' using errcode = '42501';
  end if;
  new.archived_at := null;
  new.archived_by := null;
  return new;
end;
$$;
create trigger insert_guard before insert on public.athletes
  for each row execute function app.athletes_insert_guard();

create or replace function app.assignments_consistency()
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
  if not exists (select 1 from public.athletes a where a.id = new.athlete_id and a.organization_id = new.organization_id) then
    raise exception 'athlete belongs to another organisation' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger consistency before insert or update on public.athlete_team_assignments
  for each row execute function app.assignments_consistency();

create trigger set_updated_at before update on public.athletes for each row execute function app.set_updated_at();
create trigger set_updated_at before update on public.athlete_team_assignments for each row execute function app.set_updated_at();
create trigger immutable_org before update on public.athletes for each row execute function app.prevent_organization_change();

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.athletes enable row level security;
alter table public.athlete_team_assignments enable row level security;

create policy "read visible athletes" on public.athletes for select to authenticated using (app.can_view_athlete(id));
-- Direct inserts: admins only. Head coaches create athletes through
-- public.create_athlete_with_assignment(), which also puts them on the roster.
create policy "admins insert athletes" on public.athletes for insert to authenticated with check (app.is_org_admin(organization_id));
create policy "admins and head coaches update athletes" on public.athletes for update to authenticated
  using (app.can_edit_athlete(id)) with check (app.can_edit_athlete(id));
-- No delete policy: athletes are archived, never deleted (GDPR erasure is a separate admin procedure).

create policy "read assignments of visible team seasons" on public.athlete_team_assignments for select to authenticated
  using (app.can_view_team_season(team_season_id));
create policy "managers insert assignments" on public.athlete_team_assignments for insert to authenticated
  with check (app.can_manage_team_season(team_season_id));
create policy "managers update assignments" on public.athlete_team_assignments for update to authenticated
  using (app.can_manage_team_season(team_season_id)) with check (app.can_manage_team_season(team_season_id));
create policy "managers delete assignments" on public.athlete_team_assignments for delete to authenticated
  using (app.can_manage_team_season(team_season_id));

-- -----------------------------------------------------------------------------
-- RPC: create an athlete and put her on a team season roster in one step.
-- security definer because the new athlete is not visible to a head coach
-- until the assignment exists; permission is re-checked explicitly.
-- -----------------------------------------------------------------------------
create or replace function public.create_athlete_with_assignment(
  p_team_season_id     uuid,
  p_first_name         text,
  p_last_name          text,
  p_date_of_birth      date,
  p_position           public.playing_position,
  p_default_cap_number smallint default null,
  p_status             public.athlete_status default 'active',
  p_roster_role        public.roster_role default 'regular'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
  v_id  uuid := gen_random_uuid();
begin
  if auth.uid() is null or not app.can_manage_team_season(p_team_season_id) then
    raise exception 'not allowed to add athletes to this team season' using errcode = '42501';
  end if;
  select organization_id into v_org from public.team_seasons where id = p_team_season_id;

  insert into public.athletes (id, organization_id, first_name, last_name, date_of_birth, position, default_cap_number, status, created_by)
  values (v_id, v_org, trim(p_first_name), trim(p_last_name), p_date_of_birth, p_position, p_default_cap_number, p_status, auth.uid());

  insert into public.athlete_team_assignments (athlete_id, team_season_id, roster_role, cap_number, organization_id)
  values (v_id, p_team_season_id, p_roster_role, p_default_cap_number, v_org);

  return v_id;
end;
$$;
revoke all on function public.create_athlete_with_assignment from public, anon;
grant execute on function public.create_athlete_with_assignment to authenticated;

grant execute on all functions in schema app to authenticated;
