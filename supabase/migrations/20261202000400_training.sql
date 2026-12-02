-- =============================================================================
-- 0400 Training: recurring series, sessions, staff, attendance, session notes
-- See docs/03-database.md §5.4
-- =============================================================================

create table public.training_series (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  team_season_id  uuid not null references public.team_seasons (id) on delete restrict,
  weekdays        smallint[] not null check (cardinality(weekdays) between 1 and 7 and weekdays <@ array[1,2,3,4,5,6,7]::smallint[]),
  starts_on       date not null,
  until           date not null,
  start_time      time not null,
  end_time        time not null,
  venue_id        uuid references public.venues (id) on delete set null,
  title           text,
  objectives      text,
  created_by      uuid references public.profiles (id) default auth.uid(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (until >= starts_on and until <= starts_on + 400),
  check (end_time > start_time)
);
create index on public.training_series (team_season_id);
create index on public.training_series (organization_id);
create index on public.training_series (venue_id);

create table public.training_sessions (
  id                  uuid primary key default gen_random_uuid(),
  organization_id     uuid not null references public.organizations (id) on delete restrict,
  team_season_id      uuid not null references public.team_seasons (id) on delete restrict,
  series_id           uuid references public.training_series (id) on delete set null,
  venue_id            uuid references public.venues (id) on delete set null,
  starts_at           timestamptz not null,
  ends_at             timestamptz not null,
  status              public.session_status not null default 'scheduled',
  title               text check (length(title) <= 120),
  objectives          text check (length(objectives) <= 2000),
  description         text check (length(description) <= 5000),
  intensity           smallint check (intensity between 1 and 5),
  is_series_exception boolean not null default false,
  created_by          uuid references public.profiles (id) default auth.uid(),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  check (ends_at > starts_at and ends_at <= starts_at + interval '8 hours')
);
create index sessions_team_season_time on public.training_sessions (team_season_id, starts_at);
create index on public.training_sessions (organization_id, starts_at);
create index on public.training_sessions (series_id);
create index on public.training_sessions (venue_id);

create table public.training_session_staff (
  session_id      uuid not null references public.training_sessions (id) on delete cascade,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete restrict,
  team_season_id  uuid not null references public.team_seasons (id) on delete restrict,
  role            public.staff_role not null,
  primary key (session_id, user_id)
);
create index on public.training_session_staff (user_id);
create index on public.training_session_staff (team_season_id);
create index on public.training_session_staff (organization_id);

create table public.training_attendance (
  session_id      uuid not null references public.training_sessions (id) on delete cascade,
  athlete_id      uuid not null references public.athletes (id) on delete restrict,
  organization_id uuid not null references public.organizations (id) on delete restrict,
  team_season_id  uuid not null references public.team_seasons (id) on delete restrict,
  status          public.attendance_status not null,
  minutes_late    smallint check (minutes_late between 1 and 240),
  reason          text check (length(reason) <= 200),
  recorded_by     uuid references public.profiles (id) default auth.uid(),
  recorded_at     timestamptz not null default now(),
  primary key (session_id, athlete_id),
  check (minutes_late is null or status = 'late')
);
create index on public.training_attendance (athlete_id);
create index on public.training_attendance (team_season_id);
create index on public.training_attendance (organization_id);

-- Staff-only notes about a session (kept separate so Phase 4 athlete access
-- to sessions never exposes them).
create table public.session_notes (
  id              uuid primary key default gen_random_uuid(),
  session_id      uuid not null references public.training_sessions (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete restrict,
  team_season_id  uuid not null references public.team_seasons (id) on delete restrict,
  author_id       uuid not null references public.profiles (id) default auth.uid(),
  body            text not null check (length(trim(body)) between 1 and 5000),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index on public.session_notes (session_id);
create index on public.session_notes (team_season_id);
create index on public.session_notes (organization_id);
create index on public.session_notes (author_id);

-- -----------------------------------------------------------------------------
-- Consistency triggers
-- -----------------------------------------------------------------------------
create trigger a0_set_org before insert or update on public.training_series
  for each row execute function app.set_org_from_team_season();
create trigger a0_set_org before insert or update on public.training_sessions
  for each row execute function app.set_org_from_team_season();

create or replace function app.check_venue_org()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.venue_id is not null and not exists (
    select 1 from public.venues v where v.id = new.venue_id and v.organization_id = new.organization_id
  ) then
    raise exception 'venue belongs to another organisation' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger venue_check before insert or update on public.training_series
  for each row execute function app.check_venue_org();
create trigger venue_check before insert or update on public.training_sessions
  for each row execute function app.check_venue_org();

-- Child rows of a session inherit its team season and organisation.
create or replace function app.set_from_session()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select s.organization_id, s.team_season_id
    into new.organization_id, new.team_season_id
  from public.training_sessions s where s.id = new.session_id;
  if new.organization_id is null then
    raise exception 'unknown session' using errcode = '23503';
  end if;
  return new;
end;
$$;
create trigger a0_set_from_session before insert or update on public.training_session_staff
  for each row execute function app.set_from_session();
create trigger a0_set_from_session before insert or update on public.training_attendance
  for each row execute function app.set_from_session();
create trigger a0_set_from_session before insert or update on public.session_notes
  for each row execute function app.set_from_session();

create or replace function app.session_staff_check()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.team_staff ts
    where ts.team_season_id = new.team_season_id and ts.user_id = new.user_id
  ) then
    raise exception 'coach is not on the staff of this team season' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger staff_check before insert or update on public.training_session_staff
  for each row execute function app.session_staff_check();

-- Attendance only for athletes on the team-season roster on the session date.
create or replace function app.attendance_roster_check()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_date date;
  v_tz   text;
begin
  select (s.starts_at at time zone o.timezone)::date, o.timezone into v_date, v_tz
  from public.training_sessions s
  join public.organizations o on o.id = s.organization_id
  where s.id = new.session_id;

  if not exists (
    select 1 from public.athlete_team_assignments a
    where a.athlete_id = new.athlete_id
      and a.team_season_id = new.team_season_id
      and a.starts_on <= v_date
      and (a.ends_on is null or a.ends_on >= v_date)
  ) then
    raise exception 'athlete is not on the roster for this session date' using errcode = '23514';
  end if;
  if new.status <> 'late' then
    new.minutes_late := null;
  end if;
  new.recorded_by := auth.uid();
  new.recorded_at := now();
  return new;
end;
$$;
create trigger roster_check before insert or update on public.training_attendance
  for each row execute function app.attendance_roster_check();

create trigger set_updated_at before update on public.training_series for each row execute function app.set_updated_at();
create trigger set_updated_at before update on public.training_sessions for each row execute function app.set_updated_at();
create trigger set_updated_at before update on public.session_notes for each row execute function app.set_updated_at();

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.training_series enable row level security;
alter table public.training_sessions enable row level security;
alter table public.training_session_staff enable row level security;
alter table public.training_attendance enable row level security;
alter table public.session_notes enable row level security;

create policy "read series" on public.training_series for select to authenticated using (app.can_view_team_season(team_season_id));
create policy "coaches insert series" on public.training_series for insert to authenticated with check (app.can_coach_team_season(team_season_id));
create policy "coaches update series" on public.training_series for update to authenticated
  using (app.can_coach_team_season(team_season_id)) with check (app.can_coach_team_season(team_season_id));

create policy "read sessions" on public.training_sessions for select to authenticated using (app.can_view_team_season(team_season_id));
create policy "coaches insert sessions" on public.training_sessions for insert to authenticated with check (app.can_coach_team_season(team_season_id));
create policy "coaches update sessions" on public.training_sessions for update to authenticated
  using (app.can_coach_team_season(team_season_id)) with check (app.can_coach_team_season(team_season_id));
-- No delete: sessions are cancelled (status = 'cancelled'), never deleted.

create policy "read session staff" on public.training_session_staff for select to authenticated using (app.can_view_team_season(team_season_id));
create policy "coaches insert session staff" on public.training_session_staff for insert to authenticated with check (app.can_coach_team_season(team_season_id));
create policy "coaches delete session staff" on public.training_session_staff for delete to authenticated using (app.can_coach_team_season(team_season_id));

create policy "read attendance" on public.training_attendance for select to authenticated using (app.can_view_team_season(team_season_id));
create policy "coaches insert attendance" on public.training_attendance for insert to authenticated with check (app.can_coach_team_season(team_season_id));
create policy "coaches update attendance" on public.training_attendance for update to authenticated
  using (app.can_coach_team_season(team_season_id)) with check (app.can_coach_team_season(team_season_id));
create policy "coaches delete attendance" on public.training_attendance for delete to authenticated using (app.can_coach_team_season(team_season_id));

create policy "read session notes" on public.session_notes for select to authenticated using (app.can_view_team_season(team_season_id));
create policy "coaches add session notes" on public.session_notes for insert to authenticated
  with check (app.can_coach_team_season(team_season_id) and author_id = (select auth.uid()));
create policy "authors edit own notes" on public.session_notes for update to authenticated
  using (author_id = (select auth.uid()) and app.can_coach_team_season(team_season_id))
  with check (author_id = (select auth.uid()) and app.can_coach_team_season(team_season_id));
create policy "authors or head coach delete notes" on public.session_notes for delete to authenticated
  using ((author_id = (select auth.uid()) and app.can_coach_team_season(team_season_id)) or app.can_manage_team_season(team_season_id));

-- -----------------------------------------------------------------------------
-- RPC: create a weekly series and materialise its sessions (atomic).
-- security invoker: RLS applies to every row inserted.
-- Times are local to the organisation's timezone, so DST changes keep 18:00 at 18:00.
-- -----------------------------------------------------------------------------
create or replace function public.create_training_series(
  p_team_season_id uuid,
  p_weekdays       smallint[],
  p_starts_on      date,
  p_until          date,
  p_start_time     time,
  p_end_time       time,
  p_venue_id       uuid default null,
  p_title          text default null,
  p_objectives     text default null
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_series_id uuid := gen_random_uuid();
  v_tz        text;
  v_count     integer;
begin
  select o.timezone into v_tz
  from public.team_seasons ts join public.organizations o on o.id = ts.organization_id
  where ts.id = p_team_season_id;
  if v_tz is null then
    raise exception 'unknown team season' using errcode = '23503';
  end if;

  insert into public.training_series (id, team_season_id, weekdays, starts_on, until, start_time, end_time, venue_id, title, objectives, organization_id)
  values (v_series_id, p_team_season_id, p_weekdays, p_starts_on, p_until, p_start_time, p_end_time, p_venue_id, p_title, p_objectives,
          app.team_season_org(p_team_season_id));

  insert into public.training_sessions (team_season_id, series_id, venue_id, starts_at, ends_at, title, objectives, organization_id)
  select p_team_season_id, v_series_id, p_venue_id,
         (d::date + p_start_time) at time zone v_tz,
         (d::date + p_end_time) at time zone v_tz,
         p_title, p_objectives, app.team_season_org(p_team_season_id)
  from generate_series(p_starts_on, p_until, interval '1 day') as d
  where extract(isodow from d)::smallint = any (p_weekdays);

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
revoke all on function public.create_training_series from public, anon;
grant execute on function public.create_training_series to authenticated;

-- RPC: cancel all future, not-yet-completed sessions of a series.
create or replace function public.cancel_series_from(p_series_id uuid, p_from timestamptz)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_count integer;
begin
  update public.training_sessions
     set status = 'cancelled'
   where series_id = p_series_id and starts_at >= p_from and status = 'scheduled';
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
revoke all on function public.cancel_series_from from public, anon;
grant execute on function public.cancel_series_from to authenticated;

grant execute on all functions in schema app to authenticated;
