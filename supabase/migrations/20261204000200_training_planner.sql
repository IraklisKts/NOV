-- =============================================================================
-- 1300 Training planner (Phase 2, M2.2) — docs/03-database.md §5.4
-- Reusable templates (training_plans + plan_blocks) and per-session plans
-- (session_blocks). Applying a template COPIES its blocks into the session, so
-- later template edits never rewrite past sessions.
-- =============================================================================

create table public.training_plans (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  name            text not null check (length(trim(name)) between 1 and 120),
  description     text check (length(description) <= 2000),
  visibility      text not null default 'organization' check (visibility in ('private', 'organization')),
  owner_id        uuid references public.profiles (id) default auth.uid(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index on public.training_plans (organization_id);
create index on public.training_plans (owner_id);

create table public.plan_blocks (
  id         uuid primary key default gen_random_uuid(),
  plan_id    uuid not null references public.training_plans (id) on delete cascade,
  position   smallint not null check (position between 0 and 99),
  title      text not null check (length(trim(title)) between 1 and 120),
  minutes    smallint not null check (minutes between 1 and 180),
  drill_id   uuid references public.drills (id) on delete set null,
  notes      text check (length(notes) <= 2000),
  unique (plan_id, position)
);
create index on public.plan_blocks (drill_id);

create table public.session_blocks (
  id              uuid primary key default gen_random_uuid(),
  session_id      uuid not null references public.training_sessions (id) on delete cascade,
  organization_id uuid not null default '00000000-0000-0000-0000-000000000000'::uuid references public.organizations (id) on delete restrict,
  team_season_id  uuid not null default '00000000-0000-0000-0000-000000000000'::uuid references public.team_seasons (id) on delete restrict,
  position        smallint not null check (position between 0 and 99),
  title           text not null check (length(trim(title)) between 1 and 120),
  minutes         smallint not null check (minutes between 1 and 180),
  drill_id        uuid references public.drills (id) on delete set null,
  notes           text check (length(notes) <= 2000),
  unique (session_id, position)
);
create index on public.session_blocks (team_season_id);
create index on public.session_blocks (organization_id);
create index on public.session_blocks (drill_id);

create trigger set_updated_at before update on public.training_plans for each row execute function app.set_updated_at();
create trigger immutable_org before update on public.training_plans for each row execute function app.prevent_organization_change();
create trigger a0_set_from_session before insert or update on public.session_blocks for each row execute function app.set_from_session();

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
create or replace function app.can_view_plan(p_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.training_plans p
    where p.id = p_id
      and (p.owner_id = auth.uid() or app.is_org_admin(p.organization_id)
           or (p.visibility = 'organization' and app.is_org_member(p.organization_id)))
  );
$$;
create or replace function app.can_edit_plan(p_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.training_plans p
    where p.id = p_id and (p.owner_id = auth.uid() or app.is_org_admin(p.organization_id))
  );
$$;
grant execute on function app.can_view_plan, app.can_edit_plan to authenticated;

alter table public.training_plans enable row level security;
alter table public.plan_blocks enable row level security;
alter table public.session_blocks enable row level security;

create policy "read visible plans" on public.training_plans for select to authenticated using (app.can_view_plan(id));
create policy "staff create plans" on public.training_plans for insert to authenticated
  with check (app.is_active_staff_in_org(organization_id) and owner_id = (select auth.uid()));
create policy "owners and admins update plans" on public.training_plans for update to authenticated
  using (app.can_edit_plan(id)) with check (owner_id = (select auth.uid()) or app.is_org_admin(organization_id));
create policy "owners and admins delete plans" on public.training_plans for delete to authenticated using (app.can_edit_plan(id));

create policy "read blocks of visible plans" on public.plan_blocks for select to authenticated using (app.can_view_plan(plan_id));
create policy "editors insert plan blocks" on public.plan_blocks for insert to authenticated with check (app.can_edit_plan(plan_id));
create policy "editors update plan blocks" on public.plan_blocks for update to authenticated
  using (app.can_edit_plan(plan_id)) with check (app.can_edit_plan(plan_id));
create policy "editors delete plan blocks" on public.plan_blocks for delete to authenticated using (app.can_edit_plan(plan_id));

create policy "read session blocks" on public.session_blocks for select to authenticated using (app.can_view_team_season(team_season_id));
create policy "coaches insert session blocks" on public.session_blocks for insert to authenticated with check (app.can_coach_team_season(team_season_id));
create policy "coaches update session blocks" on public.session_blocks for update to authenticated
  using (app.can_coach_team_season(team_season_id)) with check (app.can_coach_team_season(team_season_id));
create policy "coaches delete session blocks" on public.session_blocks for delete to authenticated using (app.can_coach_team_season(team_season_id));

-- -----------------------------------------------------------------------------
-- RPCs (security invoker: RLS applies to every statement)
-- p_blocks: [{"title": text, "minutes": int, "drill_id": uuid|null, "notes": text|null}] in order
-- -----------------------------------------------------------------------------
create or replace function public.save_session_blocks(p_session_id uuid, p_blocks jsonb)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_count integer;
begin
  if jsonb_typeof(p_blocks) <> 'array' or jsonb_array_length(p_blocks) > 50 then
    raise exception 'blocks must be an array of at most 50 items' using errcode = '22023';
  end if;
  if not exists (select 1 from public.training_sessions s where s.id = p_session_id and app.can_coach_team_season(s.team_season_id)) then
    raise exception 'not allowed to plan this session' using errcode = '42501';
  end if;
  delete from public.session_blocks where session_id = p_session_id;
  insert into public.session_blocks (session_id, position, title, minutes, drill_id, notes)
  select p_session_id, (b.ord - 1)::smallint, trim(b.value ->> 'title'), (b.value ->> 'minutes')::smallint,
         nullif(b.value ->> 'drill_id', '')::uuid, nullif(trim(b.value ->> 'notes'), '')
  from jsonb_array_elements(p_blocks) with ordinality as b(value, ord);
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

create or replace function public.save_training_plan(
  p_id uuid, p_organization_id uuid, p_name text, p_description text, p_visibility text, p_blocks jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid := coalesce(p_id, gen_random_uuid());
begin
  if jsonb_typeof(p_blocks) <> 'array' or jsonb_array_length(p_blocks) > 50 then
    raise exception 'blocks must be an array of at most 50 items' using errcode = '22023';
  end if;
  if p_id is null then
    insert into public.training_plans (id, organization_id, name, description, visibility, owner_id)
    values (v_id, p_organization_id, trim(p_name), nullif(trim(p_description), ''), coalesce(p_visibility, 'organization'), auth.uid());
  else
    update public.training_plans
       set name = trim(p_name), description = nullif(trim(p_description), ''), visibility = coalesce(p_visibility, 'organization')
     where id = p_id;
    if not found then
      raise exception 'plan not found or not editable' using errcode = '42501';
    end if;
    delete from public.plan_blocks where plan_id = p_id;
  end if;
  insert into public.plan_blocks (plan_id, position, title, minutes, drill_id, notes)
  select v_id, (b.ord - 1)::smallint, trim(b.value ->> 'title'), (b.value ->> 'minutes')::smallint,
         nullif(b.value ->> 'drill_id', '')::uuid, nullif(trim(b.value ->> 'notes'), '')
  from jsonb_array_elements(p_blocks) with ordinality as b(value, ord);
  return v_id;
end;
$$;

-- Copies a template's blocks into a session (replacing the session's current plan).
create or replace function public.apply_plan_to_session(p_plan_id uuid, p_session_id uuid)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not exists (select 1 from public.training_plans where id = p_plan_id) then
    raise exception 'plan not found' using errcode = 'P0002';
  end if;
  return public.save_session_blocks(p_session_id, coalesce((
    select jsonb_agg(jsonb_build_object('title', title, 'minutes', minutes, 'drill_id', drill_id, 'notes', notes) order by position)
    from public.plan_blocks where plan_id = p_plan_id
  ), '[]'::jsonb));
end;
$$;

revoke all on function public.save_session_blocks, public.save_training_plan, public.apply_plan_to_session from public, anon;
grant execute on function public.save_session_blocks, public.save_training_plan, public.apply_plan_to_session to authenticated;
