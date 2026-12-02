-- =============================================================================
-- 1400 Tactical board (Phase 2, M2.3) — docs/03-database.md §5.6, ADR 0007
-- A play = ordered frames. Each frame is a versioned JSON document (tokens,
-- arrows, texts, zones) with coordinates in METRES from the pool centre, so it
-- renders on any pool size and screen. Validated in the app (Zod) and bounded
-- here. Visibility: private (owner) or organization (all members).
-- =============================================================================

create table public.tactic_folders (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  name            text not null check (length(trim(name)) between 1 and 80),
  owner_id        uuid references public.profiles (id) default auth.uid(),
  created_at      timestamptz not null default now(),
  unique (organization_id, name)
);

create table public.tactics (
  id                 uuid primary key default gen_random_uuid(),
  organization_id    uuid not null references public.organizations (id) on delete restrict,
  folder_id          uuid references public.tactic_folders (id) on delete set null,
  name               text not null check (length(trim(name)) between 1 and 120),
  description        text check (length(description) <= 2000),
  situation          text not null default 'other' check (situation in (
                       'attack_6v6_4_2', 'attack_6v6_3_3', 'man_up_6v5', 'man_down_5v6', 'defence_m_drop',
                       'defence_press', 'defence_zone', 'counterattack', 'penalty', 'timeout', 'other')),
  pool_length_m      numeric(4,1) not null default 25 check (pool_length_m between 15 and 35),
  pool_width_m       numeric(4,1) not null default 20 check (pool_width_m between 10 and 25),
  visibility         text not null default 'organization' check (visibility in ('private', 'organization')),
  schema_version     smallint not null default 1,
  duplicated_from_id uuid references public.tactics (id) on delete set null,
  owner_id           uuid references public.profiles (id) default auth.uid(),
  archived_at        timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index on public.tactics (organization_id) where archived_at is null;
create index on public.tactics (folder_id);
create index on public.tactics (owner_id);
create index on public.tactics (duplicated_from_id);

create table public.tactic_frames (
  id          uuid primary key default gen_random_uuid(),
  tactic_id   uuid not null references public.tactics (id) on delete cascade,
  position    smallint not null check (position between 0 and 49),
  duration_ms integer not null default 1500 check (duration_ms between 300 and 10000),
  caption     text check (length(caption) <= 200),
  data        jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 50000),
  unique (tactic_id, position)
);

create trigger set_updated_at before update on public.tactics for each row execute function app.set_updated_at();
create trigger immutable_org before update on public.tactics for each row execute function app.prevent_organization_change();

create or replace function app.can_view_tactic(t_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.tactics t
    where t.id = t_id
      and (t.owner_id = auth.uid() or app.is_org_admin(t.organization_id)
           or (t.visibility = 'organization' and app.is_org_member(t.organization_id)))
  );
$$;
create or replace function app.can_edit_tactic(t_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.tactics t where t.id = t_id and (t.owner_id = auth.uid() or app.is_org_admin(t.organization_id))
  );
$$;
grant execute on function app.can_view_tactic, app.can_edit_tactic to authenticated;

alter table public.tactic_folders enable row level security;
alter table public.tactics enable row level security;
alter table public.tactic_frames enable row level security;

create policy "members read folders" on public.tactic_folders for select to authenticated using (app.is_org_member(organization_id));
create policy "staff create folders" on public.tactic_folders for insert to authenticated
  with check (app.is_active_staff_in_org(organization_id) and owner_id = (select auth.uid()));
create policy "owners and admins rename folders" on public.tactic_folders for update to authenticated
  using (owner_id = (select auth.uid()) or app.is_org_admin(organization_id))
  with check (owner_id = (select auth.uid()) or app.is_org_admin(organization_id));
create policy "owners and admins delete folders" on public.tactic_folders for delete to authenticated
  using (owner_id = (select auth.uid()) or app.is_org_admin(organization_id));

create policy "read visible tactics" on public.tactics for select to authenticated using (app.can_view_tactic(id));
create policy "staff create tactics" on public.tactics for insert to authenticated
  with check (app.is_active_staff_in_org(organization_id) and owner_id = (select auth.uid()));
create policy "owners and admins update tactics" on public.tactics for update to authenticated
  using (app.can_edit_tactic(id)) with check (owner_id = (select auth.uid()) or app.is_org_admin(organization_id));
-- No delete: tactics are archived.

create policy "read frames of visible tactics" on public.tactic_frames for select to authenticated using (app.can_view_tactic(tactic_id));
create policy "editors insert frames" on public.tactic_frames for insert to authenticated with check (app.can_edit_tactic(tactic_id));
create policy "editors update frames" on public.tactic_frames for update to authenticated
  using (app.can_edit_tactic(tactic_id)) with check (app.can_edit_tactic(tactic_id));
create policy "editors delete frames" on public.tactic_frames for delete to authenticated using (app.can_edit_tactic(tactic_id));

-- Save a play atomically. p_meta: {name, description, situation, pool_length_m, pool_width_m, visibility, folder_id}
-- p_frames: [{"duration_ms": int, "caption": text, "data": {...}}] in order.
create or replace function public.save_tactic(p_id uuid, p_organization_id uuid, p_meta jsonb, p_frames jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid := coalesce(p_id, gen_random_uuid());
  v_folder uuid := nullif(p_meta ->> 'folder_id', '')::uuid;
begin
  if jsonb_typeof(p_frames) <> 'array' or jsonb_array_length(p_frames) not between 1 and 50 then
    raise exception 'a play needs 1 to 50 frames' using errcode = '22023';
  end if;
  if v_folder is not null and not exists (
    select 1 from public.tactic_folders f where f.id = v_folder and f.organization_id = p_organization_id
  ) then
    raise exception 'folder belongs to another organisation' using errcode = '23514';
  end if;

  if p_id is null then
    insert into public.tactics (id, organization_id, folder_id, name, description, situation, pool_length_m, pool_width_m, visibility, owner_id, duplicated_from_id)
    values (v_id, p_organization_id, v_folder, trim(p_meta ->> 'name'), nullif(trim(p_meta ->> 'description'), ''),
            coalesce(p_meta ->> 'situation', 'other'), coalesce((p_meta ->> 'pool_length_m')::numeric, 25),
            coalesce((p_meta ->> 'pool_width_m')::numeric, 20), coalesce(p_meta ->> 'visibility', 'organization'), auth.uid(),
            nullif(p_meta ->> 'duplicated_from_id', '')::uuid);
  else
    update public.tactics set
      folder_id = v_folder, name = trim(p_meta ->> 'name'), description = nullif(trim(p_meta ->> 'description'), ''),
      situation = coalesce(p_meta ->> 'situation', 'other'),
      pool_length_m = coalesce((p_meta ->> 'pool_length_m')::numeric, 25), pool_width_m = coalesce((p_meta ->> 'pool_width_m')::numeric, 20),
      visibility = coalesce(p_meta ->> 'visibility', 'organization')
    where id = p_id;
    if not found then
      raise exception 'play not found or not editable' using errcode = '42501';
    end if;
    delete from public.tactic_frames where tactic_id = p_id;
  end if;

  insert into public.tactic_frames (tactic_id, position, duration_ms, caption, data)
  select v_id, (f.ord - 1)::smallint, coalesce((f.value ->> 'duration_ms')::integer, 1500),
         nullif(trim(f.value ->> 'caption'), ''), f.value -> 'data'
  from jsonb_array_elements(p_frames) with ordinality as f(value, ord);
  return v_id;
end;
$$;
revoke all on function public.save_tactic from public, anon;
grant execute on function public.save_tactic to authenticated;
