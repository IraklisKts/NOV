-- =============================================================================
-- 2300 Training periodisation
--  * training_zones       : the club's intensity zones Z1–Z5 (HR, lactate, content,
--                           pace relative to the athlete's CSS pace)
--  * age_groups.training_profile : weekly intensity split used by the planner
--                           ('u14' aerobic emphasis, Z5 < 6 %; 'u16' introduces Z4)
--  * training_groups (+ members): level / swimming groups inside a team season
--  * season_targets       : competitions the plan builds towards, per age group (track)
--  * training_weeks       : the microcycle plan (phase, load, zone and content split)
-- No new personal data: groups only link athletes already on the roster.
-- =============================================================================

-- ---------------------------------------------------------------- zones
create table public.training_zones (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  code            text not null check (code ~ '^Z[1-9]$'),
  sort_order      smallint not null default 0,
  name_el         text not null check (length(name_el) between 1 and 60),
  name_en         text not null check (length(name_en) between 1 and 60),
  hr_text         text check (length(hr_text) <= 60),
  lactate_text    text check (length(lactate_text) <= 60),
  content_el      text check (length(content_el) <= 500),
  content_en      text check (length(content_en) <= 500),
  -- pace per 100 m = CSS pace × ratio; null = open-ended (e.g. Z1 "slower than", Z5 "faster than")
  pace_ratio_fast numeric(5,3) check (pace_ratio_fast between 0.5 and 2),
  pace_ratio_slow numeric(5,3) check (pace_ratio_slow between 0.5 and 2),
  updated_at      timestamptz not null default now(),
  unique (organization_id, code),
  check (pace_ratio_fast is null or pace_ratio_slow is null or pace_ratio_fast <= pace_ratio_slow)
);
create trigger set_updated_at before update on public.training_zones for each row execute function app.set_updated_at();
create trigger immutable_org before update on public.training_zones for each row execute function app.prevent_organization_change();

alter table public.training_zones enable row level security;
create policy "members read zones" on public.training_zones for select to authenticated using (app.is_org_member(organization_id));
create policy "head coaches edit zones" on public.training_zones for update to authenticated
  using (app.is_active_staff_in_org(organization_id, array['head_coach']::public.staff_role[]))
  with check (app.is_active_staff_in_org(organization_id, array['head_coach']::public.staff_role[]));
create policy "admins add zones" on public.training_zones for insert to authenticated with check (app.is_org_admin(organization_id));
create policy "admins delete zones" on public.training_zones for delete to authenticated using (app.is_org_admin(organization_id));

-- Default zones (club methodology, CSS-based; ratios reproduce the club's pace table
-- for a CSS pace of 1:22.5 / 100 m). Existing rows are left alone.
create or replace function app.seed_training_zones(org_id uuid)
returns void language sql security definer set search_path = '' as $$
  insert into public.training_zones
    (organization_id, code, sort_order, name_el, name_en, hr_text, lactate_text, content_el, content_en, pace_ratio_fast, pace_ratio_slow)
  values
    (org_id, 'Z1', 1, 'Αποκατάσταση', 'Recovery', '50–60% HRmax', '< 2.0 mmol/L',
     'Χαλαρό κολύμπι, στατικές πάσες.', 'Easy swimming, static passing.', 1.219, null),
    (org_id, 'Z2', 2, 'Αερόβια βάση', 'Aerobic base', '60–70% HRmax', '2.0–3.0 mmol/L',
     'Συνεχές κολύμπι (χαμηλή-μέτρια ένταση), διαλειμματικό σετ με μικρό διάλειμμα (μέτρια ένταση).',
     'Continuous swimming (low–moderate), interval sets with short rest (moderate).', 1.101, 1.179),
    (org_id, 'Z3', 3, 'Κατώφλι γαλακτικού', 'Lactate threshold', '70–80% HRmax', '3.0–7.0 mmol/L',
     'Μέτρια προς υψηλή ένταση κολύμπι με σύντομο διάλειμμα.', 'Moderate-to-high swimming with short rest.', 1.040, 1.080),
    (org_id, 'Z4', 4, 'VO2max', 'VO2max', '90–100% HRmax', '8.0–12.0 mmol/L',
     'Κολύμπι υψηλής έντασης, εναλλαγές υψηλής-χαμηλής έντασης, συνεχείς κόντρες (6v5, 5v4, 3v2).',
     'High-intensity swimming, high/low alternations, continuous counters (6v5, 5v4, 3v2).', 1.000, 1.000),
    (org_id, 'Z5', 5, 'Αναερόβια σπριντ', 'Anaerobic sprint', '95–100% HRmax', '> 12.0 mmol/L',
     'Μέγιστα σπριντ 15–20μ, κόντρα 1v1.', 'Maximal 15–20 m sprints, 1v1 duels.', null, 0.900)
  on conflict (organization_id, code) do nothing;
$$;

create or replace function app.on_organization_created()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform app.seed_drill_categories(new.id);
  perform app.seed_ergo_tests(new.id);
  perform app.seed_training_zones(new.id);
  return new;
end;
$$;
select app.seed_training_zones(id) from public.organizations;

-- ---------------------------------------------------------------- age-group profile
alter table public.age_groups
  add column training_profile text not null default 'u16' check (training_profile in ('u14', 'u16'));

-- ---------------------------------------------------------------- groups
create table public.training_groups (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null default '00000000-0000-0000-0000-000000000000'::uuid references public.organizations (id) on delete restrict,
  team_season_id  uuid not null references public.team_seasons (id) on delete cascade,
  kind            text not null default 'level' check (kind in ('level', 'swim')),
  name            text not null check (length(trim(name)) between 1 and 60),
  notes           text check (length(notes) <= 500),
  sort_order      smallint not null default 0,
  created_at      timestamptz not null default now(),
  unique (team_season_id, kind, name)
);
create index on public.training_groups (organization_id);
create trigger a0_set_org before insert or update on public.training_groups
  for each row execute function app.set_org_from_team_season();

create table public.training_group_members (
  group_id        uuid not null references public.training_groups (id) on delete cascade,
  athlete_id      uuid not null references public.athletes (id) on delete cascade,
  team_season_id  uuid not null default '00000000-0000-0000-0000-000000000000'::uuid references public.team_seasons (id) on delete cascade,
  primary key (group_id, athlete_id)
);
create index on public.training_group_members (athlete_id);
create index on public.training_group_members (team_season_id);

-- Members must be on the group's team-season roster; one group per kind per athlete.
create or replace function app.training_group_member_check()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_kind text;
begin
  select g.team_season_id, g.kind into new.team_season_id, v_kind from public.training_groups g where g.id = new.group_id;
  if new.team_season_id is null then
    raise exception 'unknown group' using errcode = '23503';
  end if;
  if not exists (select 1 from public.athlete_team_assignments a
                 where a.athlete_id = new.athlete_id and a.team_season_id = new.team_season_id and a.ends_on is null) then
    raise exception 'athlete is not on this roster' using errcode = '23514';
  end if;
  if exists (select 1 from public.training_group_members m join public.training_groups g on g.id = m.group_id
             where m.athlete_id = new.athlete_id and g.team_season_id = new.team_season_id and g.kind = v_kind
               and m.group_id <> new.group_id) then
    raise exception 'athlete already in a group of this kind' using errcode = '23505';
  end if;
  return new;
end;
$$;
create trigger a0_check before insert or update on public.training_group_members
  for each row execute function app.training_group_member_check();

alter table public.training_groups enable row level security;
alter table public.training_group_members enable row level security;
create policy "staff read groups" on public.training_groups for select to authenticated using (app.can_view_team_season(team_season_id));
create policy "coaches add groups" on public.training_groups for insert to authenticated with check (app.can_coach_team_season(team_season_id));
create policy "coaches edit groups" on public.training_groups for update to authenticated
  using (app.can_coach_team_season(team_season_id)) with check (app.can_coach_team_season(team_season_id));
create policy "coaches delete groups" on public.training_groups for delete to authenticated using (app.can_coach_team_season(team_season_id));
create policy "staff read group members" on public.training_group_members for select to authenticated using (app.can_view_team_season(team_season_id));
create policy "coaches add group members" on public.training_group_members for insert to authenticated with check (app.can_coach_team_season(team_season_id));
create policy "coaches remove group members" on public.training_group_members for delete to authenticated using (app.can_coach_team_season(team_season_id));

-- ---------------------------------------------------------------- targets
create table public.season_targets (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null default '00000000-0000-0000-0000-000000000000'::uuid references public.organizations (id) on delete restrict,
  team_season_id  uuid not null references public.team_seasons (id) on delete cascade,
  -- the planning track: which age group competes (null = the whole team)
  age_group_id    uuid references public.age_groups (id) on delete restrict,
  title           text not null check (length(trim(title)) between 1 and 120),
  kind            text not null default 'championship' check (kind in ('championship', 'tournament', 'friendly', 'camp', 'other')),
  priority        text not null default 'A' check (priority in ('A', 'B', 'C')),
  starts_on       date not null,
  ends_on         date not null,
  notes           text check (length(notes) <= 1000),
  created_by      uuid references public.profiles (id) default auth.uid(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (ends_on >= starts_on and ends_on <= starts_on + 30)
);
create index on public.season_targets (team_season_id, starts_on);
create index on public.season_targets (organization_id);
create index on public.season_targets (age_group_id);
create trigger a0_set_org before insert or update on public.season_targets
  for each row execute function app.set_org_from_team_season();
create trigger set_updated_at before update on public.season_targets for each row execute function app.set_updated_at();

-- ---------------------------------------------------------------- weeks
create table public.training_weeks (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null default '00000000-0000-0000-0000-000000000000'::uuid references public.organizations (id) on delete restrict,
  team_season_id  uuid not null references public.team_seasons (id) on delete cascade,
  age_group_id    uuid references public.age_groups (id) on delete restrict,
  week_start      date not null check (extract(isodow from week_start) = 1),
  phase           text not null check (phase in ('general_prep', 'specific_prep', 'pre_competition', 'taper', 'competition', 'recovery')),
  load            smallint not null check (load between 1 and 10),
  z1 smallint not null check (z1 between 0 and 100),
  z2 smallint not null check (z2 between 0 and 100),
  z3 smallint not null check (z3 between 0 and 100),
  z4 smallint not null check (z4 between 0 and 100),
  z5 smallint not null check (z5 between 0 and 100),
  swim_long smallint not null check (swim_long between 0 and 100),
  swim_short smallint not null check (swim_short between 0 and 100),
  technique smallint not null check (technique between 0 and 100),
  tactics smallint not null check (tactics between 0 and 100),
  games smallint not null check (games between 0 and 100),
  notes           text check (length(notes) <= 2000),
  -- edited by the coach: regenerating the plan keeps it
  is_manual       boolean not null default false,
  updated_at      timestamptz not null default now(),
  check (z1 + z2 + z3 + z4 + z5 = 100),
  check (swim_long + swim_short + technique + tactics + games = 100),
  unique nulls not distinct (team_season_id, age_group_id, week_start)
);
create index on public.training_weeks (organization_id);
create index on public.training_weeks (age_group_id);
create trigger a0_set_org before insert or update on public.training_weeks
  for each row execute function app.set_org_from_team_season();
create trigger set_updated_at before update on public.training_weeks for each row execute function app.set_updated_at();

-- Track age groups must belong to the same organisation.
create or replace function app.periodization_age_group_check()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.age_group_id is not null and not exists (
    select 1 from public.age_groups g where g.id = new.age_group_id and g.organization_id = new.organization_id
  ) then
    raise exception 'age group belongs to another organisation' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger a1_age_group before insert or update on public.season_targets
  for each row execute function app.periodization_age_group_check();
create trigger a1_age_group before insert or update on public.training_weeks
  for each row execute function app.periodization_age_group_check();

alter table public.season_targets enable row level security;
alter table public.training_weeks enable row level security;
create policy "staff read targets" on public.season_targets for select to authenticated using (app.can_view_team_season(team_season_id));
create policy "head coaches add targets" on public.season_targets for insert to authenticated with check (app.can_manage_team_season(team_season_id));
create policy "head coaches edit targets" on public.season_targets for update to authenticated
  using (app.can_manage_team_season(team_season_id)) with check (app.can_manage_team_season(team_season_id));
create policy "head coaches delete targets" on public.season_targets for delete to authenticated using (app.can_manage_team_season(team_season_id));
create policy "staff read weeks" on public.training_weeks for select to authenticated using (app.can_view_team_season(team_season_id));
create policy "head coaches add weeks" on public.training_weeks for insert to authenticated with check (app.can_manage_team_season(team_season_id));
create policy "head coaches edit weeks" on public.training_weeks for update to authenticated
  using (app.can_manage_team_season(team_season_id)) with check (app.can_manage_team_season(team_season_id));
create policy "head coaches delete weeks" on public.training_weeks for delete to authenticated using (app.can_manage_team_season(team_season_id));
