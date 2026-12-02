-- =============================================================================
-- 0100 Foundation: extensions, private schema, enums, identity & tenancy
-- See docs/03-database.md §5.1 and docs/04-roles-permissions.md
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;
create extension if not exists unaccent with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- Private schema for helper functions. Not exposed through the Data API.
create schema if not exists app;
revoke all on schema app from public;
grant usage on schema app to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Enums (stable code-level sets; translated in the UI)
-- -----------------------------------------------------------------------------
create type public.org_role          as enum ('club_admin', 'member');
create type public.member_status     as enum ('invited', 'active', 'suspended');
create type public.staff_role        as enum ('head_coach', 'assistant_coach', 'analyst');
create type public.team_gender       as enum ('female', 'male', 'mixed');
create type public.playing_position  as enum ('goalkeeper', 'centre_forward', 'centre_back', 'driver', 'wing', 'utility');
create type public.athlete_status    as enum ('active', 'injured', 'inactive', 'left_club');
create type public.roster_role       as enum ('regular', 'guest', 'trial');
create type public.season_status     as enum ('planned', 'active', 'archived');
create type public.session_status    as enum ('scheduled', 'completed', 'cancelled');
create type public.attendance_status as enum ('present', 'absent', 'excused', 'late');
create type public.match_status      as enum ('scheduled', 'live', 'finished', 'postponed', 'cancelled');
create type public.match_plan_status as enum ('draft', 'final');
create type public.overtime_rule     as enum ('none', 'extra_periods', 'penalty_shootout', 'extra_periods_then_shootout');

-- -----------------------------------------------------------------------------
-- Generic trigger helpers
-- -----------------------------------------------------------------------------
create or replace function app.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- organization_id can never change after insert (prevents moving rows across tenants)
create or replace function app.prevent_organization_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.organization_id is distinct from old.organization_id then
    raise exception 'organization_id is immutable' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- Accent- and case-insensitive search text (Greek-aware: final sigma → sigma)
create or replace function app.normalize_search(input text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select replace(lower(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(input, ''))), 'ς', 'σ');
$$;

-- -----------------------------------------------------------------------------
-- Organisations & departments
-- -----------------------------------------------------------------------------
create table public.organizations (
  id             uuid primary key default gen_random_uuid(),
  name           text not null check (length(trim(name)) between 1 and 200),
  name_en        text,
  short_name     text not null check (length(trim(short_name)) between 1 and 20),
  slug           text not null unique check (slug ~ '^[a-z0-9-]{2,40}$'),
  timezone       text not null default 'Europe/Athens',
  default_locale text not null default 'el' check (default_locale in ('el', 'en')),
  logo_path      text,
  settings       jsonb not null default '{"athlete_photos_enabled": false}'::jsonb,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create table public.departments (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  sport           text not null default 'water_polo',
  name            text not null,
  name_en         text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (organization_id, sport)
);
create index on public.departments (organization_id);

-- -----------------------------------------------------------------------------
-- Profiles (1:1 with auth.users) and platform admins
-- -----------------------------------------------------------------------------
create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  full_name    text not null default '' check (length(full_name) <= 200),
  locale       text not null default 'el' check (locale in ('el', 'en')),
  avatar_path  text,
  last_seen_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create or replace function app.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, locale)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    case when new.raw_user_meta_data ->> 'locale' = 'en' then 'en' else 'el' end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function app.handle_new_user();

create table public.platform_admins (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id)
);

create table public.organization_members (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  role            public.org_role not null default 'member',
  status          public.member_status not null default 'active',
  invited_by      uuid references public.profiles (id),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (organization_id, user_id)
);
create index on public.organization_members (user_id) where status = 'active';

-- -----------------------------------------------------------------------------
-- Core authorisation helpers (security definer: they read membership tables
-- directly, so policies don't recurse through RLS). Always stable, fixed path.
-- -----------------------------------------------------------------------------
create or replace function app.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.platform_admins pa where pa.user_id = auth.uid());
$$;

create or replace function app.is_org_admin(org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app.is_super_admin() or exists (
    select 1 from public.organization_members m
    where m.organization_id = org_id
      and m.user_id = auth.uid()
      and m.role = 'club_admin'
      and m.status = 'active'
  );
$$;

create or replace function app.is_org_member(org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app.is_super_admin() or exists (
    select 1 from public.organization_members m
    where m.organization_id = org_id
      and m.user_id = auth.uid()
      and m.status = 'active'
  );
$$;

-- -----------------------------------------------------------------------------
-- updated_at triggers & RLS
-- -----------------------------------------------------------------------------
create trigger set_updated_at before update on public.organizations for each row execute function app.set_updated_at();
create trigger set_updated_at before update on public.departments for each row execute function app.set_updated_at();
create trigger set_updated_at before update on public.profiles for each row execute function app.set_updated_at();
create trigger set_updated_at before update on public.organization_members for each row execute function app.set_updated_at();
create trigger immutable_org before update on public.departments for each row execute function app.prevent_organization_change();
create trigger immutable_org before update on public.organization_members for each row execute function app.prevent_organization_change();

alter table public.organizations enable row level security;
alter table public.departments enable row level security;
alter table public.profiles enable row level security;
alter table public.platform_admins enable row level security;
alter table public.organization_members enable row level security;

-- organizations
create policy "members read their organisation" on public.organizations
  for select to authenticated using (app.is_org_member(id));
create policy "super admins create organisations" on public.organizations
  for insert to authenticated with check (app.is_super_admin());
create policy "org admins update their organisation" on public.organizations
  for update to authenticated using (app.is_org_admin(id)) with check (app.is_org_admin(id));

-- departments
create policy "members read departments" on public.departments
  for select to authenticated using (app.is_org_member(organization_id));
create policy "org admins manage departments" on public.departments
  for insert to authenticated with check (app.is_org_admin(organization_id));
create policy "org admins update departments" on public.departments
  for update to authenticated using (app.is_org_admin(organization_id)) with check (app.is_org_admin(organization_id));

-- profiles: own profile, plus profiles of people in the same organisation (names of colleagues)
create or replace function app.shares_organization(other_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app.is_super_admin() or exists (
    select 1
    from public.organization_members mine
    join public.organization_members theirs on theirs.organization_id = mine.organization_id
    where mine.user_id = auth.uid() and mine.status = 'active'
      and theirs.user_id = other_user
  );
$$;

create policy "read own and colleague profiles" on public.profiles
  for select to authenticated using (id = (select auth.uid()) or app.shares_organization(id));
create policy "update own profile" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- platform_admins: only super admins can see the list; changes only via service role / SQL
create policy "super admins read platform admins" on public.platform_admins
  for select to authenticated using (app.is_super_admin());

-- organization_members
create policy "members read memberships of their org" on public.organization_members
  for select to authenticated using (user_id = (select auth.uid()) or app.is_org_member(organization_id));
create policy "org admins add members" on public.organization_members
  for insert to authenticated with check (app.is_org_admin(organization_id));
create policy "org admins update members" on public.organization_members
  for update to authenticated using (app.is_org_admin(organization_id)) with check (app.is_org_admin(organization_id));
create policy "org admins remove members" on public.organization_members
  for delete to authenticated using (app.is_org_admin(organization_id));

grant execute on all functions in schema app to authenticated;
