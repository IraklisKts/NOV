-- =============================================================================
-- 0200 Club structure: seasons, age groups, venues, teams, team seasons, staff
-- See docs/03-database.md §5.2. Nothing here is specific to the pilot team.
-- =============================================================================

create table public.seasons (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  name            text not null check (length(trim(name)) between 1 and 40),
  starts_on       date not null,
  ends_on         date not null,
  status          public.season_status not null default 'planned',
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (organization_id, name),
  check (ends_on > starts_on)
);
create unique index seasons_one_active_per_org on public.seasons (organization_id) where status = 'active';

-- Age groups carry NO eligibility logic (eligibility belongs to competitions).
create table public.age_groups (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  code            text not null check (code ~ '^[A-Z0-9_]{1,30}$'),
  name_el         text not null,
  name_en         text not null,
  gender_scope    public.team_gender not null,
  description     text,
  sort_order      smallint not null default 0,
  archived_at     timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (organization_id, code)
);

create table public.venues (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  name            text not null check (length(trim(name)) between 1 and 120),
  address         text,
  pool_length_m   numeric(4,1) check (pool_length_m between 10 and 50),
  pool_width_m    numeric(4,1) check (pool_width_m between 5 and 30),
  is_home         boolean not null default false,
  archived_at     timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index on public.venues (organization_id);

create table public.teams (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  department_id   uuid not null references public.departments (id) on delete restrict,
  name            text not null check (length(trim(name)) between 1 and 80),
  name_en         text,
  short_name      text not null check (length(trim(short_name)) between 1 and 20),
  gender          public.team_gender not null,
  age_group_id    uuid not null references public.age_groups (id) on delete restrict,
  color           text check (color ~ '^#[0-9A-Fa-f]{6}$'),
  archived_at     timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index on public.teams (organization_id);
create index on public.teams (department_id);
create index on public.teams (age_group_id);

-- A team in one season: the unit of access control.
create table public.team_seasons (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete restrict,
  team_id          uuid not null references public.teams (id) on delete restrict,
  season_id        uuid not null references public.seasons (id) on delete restrict,
  label            text,
  default_venue_id uuid references public.venues (id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (team_id, season_id)
);
create index on public.team_seasons (organization_id);
create index on public.team_seasons (season_id);
create index on public.team_seasons (default_venue_id);

create table public.team_staff (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  team_season_id  uuid not null references public.team_seasons (id) on delete restrict,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  role            public.staff_role not null,
  starts_on       date not null default current_date,
  ends_on         date,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (ends_on is null or ends_on >= starts_on)
);
create unique index team_staff_one_active_role on public.team_staff (team_season_id, user_id, role) where ends_on is null;
create index team_staff_user_lookup on public.team_staff (user_id, team_season_id);
create index on public.team_staff (organization_id);

-- -----------------------------------------------------------------------------
-- Tenant consistency: child rows take organization_id from their parent and
-- may only reference rows of the same organisation.
-- -----------------------------------------------------------------------------
create or replace function app.team_seasons_consistency()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  team_org uuid;
  season_org uuid;
begin
  select organization_id into team_org from public.teams where id = new.team_id;
  select organization_id into season_org from public.seasons where id = new.season_id;
  if team_org is null or season_org is null or team_org <> season_org then
    raise exception 'team and season must belong to the same organisation' using errcode = '23514';
  end if;
  new.organization_id := team_org;
  if new.default_venue_id is not null and not exists (
    select 1 from public.venues v where v.id = new.default_venue_id and v.organization_id = team_org
  ) then
    raise exception 'venue belongs to another organisation' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger consistency before insert or update on public.team_seasons
  for each row execute function app.team_seasons_consistency();

create or replace function app.teams_consistency()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.departments d where d.id = new.department_id and d.organization_id = new.organization_id)
     or not exists (select 1 from public.age_groups a where a.id = new.age_group_id and a.organization_id = new.organization_id) then
    raise exception 'department and age group must belong to the team''s organisation' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger consistency before insert or update on public.teams
  for each row execute function app.teams_consistency();

-- Generic: set organization_id from a team_season_id column.
create or replace function app.set_org_from_team_season()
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
  return new;
end;
$$;
create trigger a0_set_org before insert or update on public.team_staff
  for each row execute function app.set_org_from_team_season();

create or replace function app.team_staff_member_check()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.organization_members m
    where m.organization_id = new.organization_id and m.user_id = new.user_id
  ) then
    raise exception 'staff must be a member of the organisation' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger member_check before insert or update on public.team_staff
  for each row execute function app.team_staff_member_check();

-- -----------------------------------------------------------------------------
-- Team-season authorisation helpers
-- "Active" = assignment not ended AND season not archived. Historical (ended)
-- assignments keep read access only (confirmed decision Q9).
-- -----------------------------------------------------------------------------
create or replace function app.has_active_staff_role(ts_id uuid, roles public.staff_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.team_staff s
    join public.team_seasons ts on ts.id = s.team_season_id
    join public.seasons se on se.id = ts.season_id
    join public.organization_members m
      on m.organization_id = s.organization_id and m.user_id = s.user_id and m.status = 'active'
    where s.team_season_id = ts_id
      and s.user_id = auth.uid()
      and s.role = any (roles)
      and (s.ends_on is null or s.ends_on >= current_date)
      and se.status <> 'archived'
  );
$$;

create or replace function app.team_season_org(ts_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select organization_id from public.team_seasons where id = ts_id;
$$;

create or replace function app.can_view_team_season(ts_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app.is_org_admin(app.team_season_org(ts_id)) or exists (
    select 1
    from public.team_staff s
    join public.organization_members m
      on m.organization_id = s.organization_id and m.user_id = s.user_id and m.status = 'active'
    where s.team_season_id = ts_id and s.user_id = auth.uid()
  );
$$;

create or replace function app.can_manage_team_season(ts_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app.is_org_admin(app.team_season_org(ts_id))
      or app.has_active_staff_role(ts_id, array['head_coach']::public.staff_role[]);
$$;

create or replace function app.can_coach_team_season(ts_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app.is_org_admin(app.team_season_org(ts_id))
      or app.has_active_staff_role(ts_id, array['head_coach', 'assistant_coach']::public.staff_role[]);
$$;

-- Any active staff role in the organisation (used for org-wide resources like opponents)
create or replace function app.is_active_staff_in_org(org_id uuid, roles public.staff_role[] default null)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app.is_org_admin(org_id) or exists (
    select 1
    from public.team_staff s
    join public.team_seasons ts on ts.id = s.team_season_id
    join public.seasons se on se.id = ts.season_id
    join public.organization_members m
      on m.organization_id = s.organization_id and m.user_id = s.user_id and m.status = 'active'
    where s.organization_id = org_id
      and s.user_id = auth.uid()
      and (roles is null or s.role = any (roles))
      and (s.ends_on is null or s.ends_on >= current_date)
      and se.status <> 'archived'
  );
$$;

-- -----------------------------------------------------------------------------
-- Triggers & RLS
-- -----------------------------------------------------------------------------
create trigger set_updated_at before update on public.seasons for each row execute function app.set_updated_at();
create trigger set_updated_at before update on public.age_groups for each row execute function app.set_updated_at();
create trigger set_updated_at before update on public.venues for each row execute function app.set_updated_at();
create trigger set_updated_at before update on public.teams for each row execute function app.set_updated_at();
create trigger set_updated_at before update on public.team_seasons for each row execute function app.set_updated_at();
create trigger set_updated_at before update on public.team_staff for each row execute function app.set_updated_at();
create trigger immutable_org before update on public.seasons for each row execute function app.prevent_organization_change();
create trigger immutable_org before update on public.age_groups for each row execute function app.prevent_organization_change();
create trigger immutable_org before update on public.venues for each row execute function app.prevent_organization_change();
create trigger immutable_org before update on public.teams for each row execute function app.prevent_organization_change();

alter table public.seasons enable row level security;
alter table public.age_groups enable row level security;
alter table public.venues enable row level security;
alter table public.teams enable row level security;
alter table public.team_seasons enable row level security;
alter table public.team_staff enable row level security;

-- Organisation-wide reference data: readable by members, managed by org admins
create policy "members read seasons" on public.seasons for select to authenticated using (app.is_org_member(organization_id));
create policy "admins insert seasons" on public.seasons for insert to authenticated with check (app.is_org_admin(organization_id));
create policy "admins update seasons" on public.seasons for update to authenticated using (app.is_org_admin(organization_id)) with check (app.is_org_admin(organization_id));

create policy "members read age groups" on public.age_groups for select to authenticated using (app.is_org_member(organization_id));
create policy "admins insert age groups" on public.age_groups for insert to authenticated with check (app.is_org_admin(organization_id));
create policy "admins update age groups" on public.age_groups for update to authenticated using (app.is_org_admin(organization_id)) with check (app.is_org_admin(organization_id));

create policy "members read venues" on public.venues for select to authenticated using (app.is_org_member(organization_id));
create policy "admins insert venues" on public.venues for insert to authenticated with check (app.is_org_admin(organization_id));
create policy "admins update venues" on public.venues for update to authenticated using (app.is_org_admin(organization_id)) with check (app.is_org_admin(organization_id));

-- Teams: staff see teams they have (had) a team season in; admins see all
create policy "read accessible teams" on public.teams for select to authenticated using (
  app.is_org_admin(organization_id)
  or exists (select 1 from public.team_seasons ts where ts.team_id = teams.id and app.can_view_team_season(ts.id))
);
create policy "admins insert teams" on public.teams for insert to authenticated with check (app.is_org_admin(organization_id));
create policy "admins update teams" on public.teams for update to authenticated using (app.is_org_admin(organization_id)) with check (app.is_org_admin(organization_id));

create policy "read accessible team seasons" on public.team_seasons for select to authenticated using (app.can_view_team_season(id));
create policy "admins insert team seasons" on public.team_seasons for insert to authenticated with check (app.is_org_admin(organization_id));
create policy "admins and head coaches update team seasons" on public.team_seasons for update to authenticated
  using (app.can_manage_team_season(id)) with check (app.can_manage_team_season(id));

create policy "read staff of accessible team seasons" on public.team_staff for select to authenticated using (app.can_view_team_season(team_season_id));
create policy "admins insert staff" on public.team_staff for insert to authenticated with check (app.is_org_admin(organization_id));
create policy "admins update staff" on public.team_staff for update to authenticated using (app.is_org_admin(organization_id)) with check (app.is_org_admin(organization_id));
create policy "admins delete staff" on public.team_staff for delete to authenticated using (app.is_org_admin(organization_id));

grant execute on all functions in schema app to authenticated;
