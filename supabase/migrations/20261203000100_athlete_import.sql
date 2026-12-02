-- =============================================================================
-- 0800 Athlete CSV import (club admins only, all-or-nothing)
-- Only the minimised pilot fields can be imported.
-- =============================================================================

create table public.data_imports (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  team_season_id  uuid references public.team_seasons (id) on delete set null,
  kind            text not null check (kind in ('athletes_csv')),
  file_name       text check (length(file_name) <= 200),
  rows_total      integer not null check (rows_total >= 0),
  rows_imported   integer not null check (rows_imported >= 0),
  rows_skipped    integer not null check (rows_skipped >= 0),
  created_by      uuid references public.profiles (id) default auth.uid(),
  created_at      timestamptz not null default now()
);
create index on public.data_imports (organization_id, created_at desc);
create index on public.data_imports (team_season_id);

alter table public.data_imports enable row level security;
create policy "org admins read imports" on public.data_imports
  for select to authenticated using (app.is_org_admin(organization_id));
-- Rows are written only by public.import_athletes (security definer).

-- p_rows: [{"first_name","last_name","date_of_birth","position","cap_number","status","roster_role"}]
-- Existing athletes (same first name, last name and date of birth, case/accent-insensitive)
-- are not duplicated: they are added to the roster if not already on it.
create or replace function public.import_athletes(p_team_season_id uuid, p_rows jsonb, p_file_name text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org      uuid;
  v_row      jsonb;
  v_athlete  uuid;
  v_created  integer := 0;
  v_linked   integer := 0;
  v_skipped  integer := 0;
begin
  select organization_id into v_org from public.team_seasons where id = p_team_season_id;
  if v_org is null then
    raise exception 'unknown team season' using errcode = 'P0002';
  end if;
  if auth.uid() is null or not app.is_org_admin(v_org) then
    raise exception 'only club admins can import athletes' using errcode = '42501';
  end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 500 then
    raise exception 'rows must be an array of at most 500 items' using errcode = '22023';
  end if;

  for v_row in select * from jsonb_array_elements(p_rows)
  loop
    select a.id into v_athlete
    from public.athletes a
    where a.organization_id = v_org
      and a.search_text = app.normalize_search((v_row ->> 'first_name') || ' ' || (v_row ->> 'last_name'))
      and a.date_of_birth = (v_row ->> 'date_of_birth')::date
    limit 1;

    if v_athlete is null then
      v_athlete := gen_random_uuid();
      insert into public.athletes (id, organization_id, first_name, last_name, date_of_birth, position, default_cap_number, status, created_by)
      values (v_athlete, v_org, trim(v_row ->> 'first_name'), trim(v_row ->> 'last_name'), (v_row ->> 'date_of_birth')::date,
              (v_row ->> 'position')::public.playing_position, nullif(v_row ->> 'cap_number', '')::smallint,
              coalesce(nullif(v_row ->> 'status', ''), 'active')::public.athlete_status, auth.uid());
      v_created := v_created + 1;
    elsif exists (
      select 1 from public.athlete_team_assignments
      where athlete_id = v_athlete and team_season_id = p_team_season_id and ends_on is null
    ) then
      v_skipped := v_skipped + 1;
      continue;
    else
      v_linked := v_linked + 1;
    end if;

    insert into public.athlete_team_assignments (athlete_id, team_season_id, roster_role, cap_number)
    values (v_athlete, p_team_season_id, coalesce(nullif(v_row ->> 'roster_role', ''), 'regular')::public.roster_role,
            nullif(v_row ->> 'cap_number', '')::smallint);
  end loop;

  insert into public.data_imports (organization_id, team_season_id, kind, file_name, rows_total, rows_imported, rows_skipped)
  values (v_org, p_team_season_id, 'athletes_csv', left(p_file_name, 200), jsonb_array_length(p_rows), v_created + v_linked, v_skipped);

  return jsonb_build_object('created', v_created, 'linked', v_linked, 'skipped', v_skipped);
end;
$$;
revoke all on function public.import_athletes from public, anon;
grant execute on function public.import_athletes to authenticated;
