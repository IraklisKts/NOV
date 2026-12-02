-- =============================================================================
-- 1200 Drill library (Phase 2, M2.1) — docs/03-database.md §5.5
-- Organisation-wide exercise library. Visibility: 'private' (owner only) or
-- 'organization' (all members). Images are deferred; videos are links only.
-- =============================================================================

create table public.drill_categories (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  code            text not null check (code ~ '^[a-z0-9_]{1,40}$'),
  name_el         text not null,
  name_en         text not null,
  sort_order      smallint not null default 0,
  created_at      timestamptz not null default now(),
  unique (organization_id, code)
);

create table public.drills (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete restrict,
  name             text not null check (length(trim(name)) between 1 and 160),
  description      text check (length(description) <= 5000),
  objective        text check (length(objective) <= 2000),
  difficulty       smallint not null default 3 check (difficulty between 1 and 5),
  duration_minutes smallint check (duration_minutes between 1 and 180),
  min_athletes     smallint check (min_athletes between 1 and 40),
  max_athletes     smallint check (max_athletes between 1 and 40),
  equipment        text[] not null default '{}',
  instructions     text[] not null default '{}',
  video_urls       text[] not null default '{}',
  coaching_notes   text check (length(coaching_notes) <= 5000),
  visibility       text not null default 'organization' check (visibility in ('private', 'organization')),
  owner_id         uuid references public.profiles (id) default auth.uid(),
  search_text      text generated always as (app.normalize_search(name || ' ' || coalesce(description, '') || ' ' || coalesce(objective, ''))) stored,
  archived_at      timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (max_athletes is null or min_athletes is null or max_athletes >= min_athletes),
  check (cardinality(instructions) <= 30 and cardinality(equipment) <= 30 and cardinality(video_urls) <= 10)
);
create index on public.drills (organization_id) where archived_at is null;
create index on public.drills (owner_id);
create index drills_search_trgm on public.drills using gin (search_text extensions.gin_trgm_ops);

-- Video links must be https URLs (no javascript:/data: links).
create or replace function app.drills_validate()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  u text;
begin
  foreach u in array new.video_urls loop
    if u !~ '^https://[^[:space:]]{4,}$' or length(u) > 500 then
      raise exception 'video links must be https URLs' using errcode = '23514';
    end if;
  end loop;
  return new;
end;
$$;
create trigger validate before insert or update on public.drills for each row execute function app.drills_validate();

create table public.drill_category_links (
  drill_id    uuid not null references public.drills (id) on delete cascade,
  category_id uuid not null references public.drill_categories (id) on delete cascade,
  primary key (drill_id, category_id)
);
create index on public.drill_category_links (category_id);

create table public.drill_favorites (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  drill_id   uuid not null references public.drills (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, drill_id)
);
create index on public.drill_favorites (drill_id);

create trigger set_updated_at before update on public.drills for each row execute function app.set_updated_at();
create trigger immutable_org before update on public.drills for each row execute function app.prevent_organization_change();

-- -----------------------------------------------------------------------------
-- Helpers & RLS
-- -----------------------------------------------------------------------------
create or replace function app.can_view_drill(d_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.drills d
    where d.id = d_id
      and (d.owner_id = auth.uid()
           or app.is_org_admin(d.organization_id)
           or (d.visibility = 'organization' and app.is_org_member(d.organization_id)))
  );
$$;

create or replace function app.can_edit_drill(d_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.drills d
    where d.id = d_id and (d.owner_id = auth.uid() or app.is_org_admin(d.organization_id))
  );
$$;
grant execute on function app.can_view_drill, app.can_edit_drill to authenticated;

alter table public.drill_categories enable row level security;
alter table public.drills enable row level security;
alter table public.drill_category_links enable row level security;
alter table public.drill_favorites enable row level security;

create policy "members read drill categories" on public.drill_categories for select to authenticated using (app.is_org_member(organization_id));
create policy "admins insert drill categories" on public.drill_categories for insert to authenticated with check (app.is_org_admin(organization_id));
create policy "admins update drill categories" on public.drill_categories for update to authenticated
  using (app.is_org_admin(organization_id)) with check (app.is_org_admin(organization_id));

create policy "read visible drills" on public.drills for select to authenticated using (app.can_view_drill(id));
create policy "staff create drills" on public.drills for insert to authenticated
  with check (app.is_active_staff_in_org(organization_id) and owner_id = (select auth.uid()));
create policy "owners and admins update drills" on public.drills for update to authenticated
  using (app.can_edit_drill(id)) with check (owner_id = (select auth.uid()) or app.is_org_admin(organization_id));
-- No delete: drills are archived (they may be used in past session plans).

create policy "read links of visible drills" on public.drill_category_links for select to authenticated using (app.can_view_drill(drill_id));
create policy "editors add links" on public.drill_category_links for insert to authenticated with check (app.can_edit_drill(drill_id));
create policy "editors remove links" on public.drill_category_links for delete to authenticated using (app.can_edit_drill(drill_id));

create policy "own favourites" on public.drill_favorites for select to authenticated using (user_id = (select auth.uid()));
create policy "add own favourites" on public.drill_favorites for insert to authenticated
  with check (user_id = (select auth.uid()) and app.can_view_drill(drill_id));
create policy "remove own favourites" on public.drill_favorites for delete to authenticated using (user_id = (select auth.uid()));

-- Default categories for every existing and future organisation (club can add more).
create or replace function app.seed_drill_categories(org_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.drill_categories (organization_id, code, name_el, name_en, sort_order) values
    (org_id, 'swimming', 'Κολύμβηση', 'Swimming', 10),
    (org_id, 'conditioning', 'Φυσική κατάσταση', 'Conditioning', 20),
    (org_id, 'shooting', 'Σουτ', 'Shooting', 30),
    (org_id, 'passing', 'Πάσες', 'Passing', 40),
    (org_id, 'goalkeeping', 'Τερματοφύλαξη', 'Goalkeeping', 50),
    (org_id, 'defence', 'Άμυνα', 'Defence', 60),
    (org_id, 'attack', 'Επίθεση', 'Attack', 70),
    (org_id, 'man_up', 'Παίκτρια παραπάνω (6v5)', 'Man-up', 80),
    (org_id, 'man_down', 'Παίκτρια λιγότερο (5v6)', 'Man-down', 90),
    (org_id, 'counterattack', 'Αντεπίθεση', 'Counterattack', 100),
    (org_id, 'tactical', 'Τακτική', 'Tactical exercises', 110)
  on conflict (organization_id, code) do nothing;
$$;

create or replace function app.on_organization_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform app.seed_drill_categories(new.id);
  return new;
end;
$$;
create trigger seed_defaults after insert on public.organizations for each row execute function app.on_organization_created();

select app.seed_drill_categories(id) from public.organizations;

-- RPC: save a drill with its categories atomically (create when p_id is null).
create or replace function public.save_drill(p_id uuid, p_organization_id uuid, p_drill jsonb, p_category_ids uuid[])
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid := coalesce(p_id, gen_random_uuid());
begin
  if p_id is null then
    insert into public.drills (id, organization_id, name, description, objective, difficulty, duration_minutes, min_athletes, max_athletes,
                               equipment, instructions, video_urls, coaching_notes, visibility, owner_id)
    values (v_id, p_organization_id, p_drill ->> 'name', p_drill ->> 'description', p_drill ->> 'objective',
            coalesce((p_drill ->> 'difficulty')::smallint, 3), (p_drill ->> 'duration_minutes')::smallint,
            (p_drill ->> 'min_athletes')::smallint, (p_drill ->> 'max_athletes')::smallint,
            coalesce(array(select jsonb_array_elements_text(p_drill -> 'equipment')), '{}'),
            coalesce(array(select jsonb_array_elements_text(p_drill -> 'instructions')), '{}'),
            coalesce(array(select jsonb_array_elements_text(p_drill -> 'video_urls')), '{}'),
            p_drill ->> 'coaching_notes', coalesce(p_drill ->> 'visibility', 'organization'), auth.uid());
  else
    update public.drills set
      name = p_drill ->> 'name', description = p_drill ->> 'description', objective = p_drill ->> 'objective',
      difficulty = coalesce((p_drill ->> 'difficulty')::smallint, 3), duration_minutes = (p_drill ->> 'duration_minutes')::smallint,
      min_athletes = (p_drill ->> 'min_athletes')::smallint, max_athletes = (p_drill ->> 'max_athletes')::smallint,
      equipment = coalesce(array(select jsonb_array_elements_text(p_drill -> 'equipment')), '{}'),
      instructions = coalesce(array(select jsonb_array_elements_text(p_drill -> 'instructions')), '{}'),
      video_urls = coalesce(array(select jsonb_array_elements_text(p_drill -> 'video_urls')), '{}'),
      coaching_notes = p_drill ->> 'coaching_notes', visibility = coalesce(p_drill ->> 'visibility', 'organization')
    where id = p_id;
    if not found then
      raise exception 'drill not found or not editable' using errcode = '42501';
    end if;
    delete from public.drill_category_links where drill_id = p_id;
  end if;

  insert into public.drill_category_links (drill_id, category_id)
  select v_id, c.id from public.drill_categories c
  where c.id = any (coalesce(p_category_ids, '{}'))
    and c.organization_id = (select organization_id from public.drills where id = v_id);
  return v_id;
end;
$$;
revoke all on function public.save_drill from public, anon;
grant execute on function public.save_drill to authenticated;
