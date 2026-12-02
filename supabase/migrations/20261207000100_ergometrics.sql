-- =============================================================================
-- 1800 Ergometric / fitness tests (Εργομετρικά)
--  * ergo_tests: per-club catalogue (unit, whether lower or higher is better)
--  * ergo_sessions: a testing day for a team season, with its battery of tests
--  * ergo_results: one value per athlete × test × session
-- Data minimisation: the default catalogue holds PERFORMANCE measures only
-- (times, distances, heights, velocities). Physiological measures such as heart
-- rate or blood lactate may be health data under GDPR and need the club's/DPO's
-- approval before being added (docs/00-README.md decisions log).
-- =============================================================================

create table public.ergo_tests (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  code            text not null check (code ~ '^[a-z0-9_]{1,40}$'),
  name_el         text not null check (length(trim(name_el)) between 1 and 120),
  name_en         text not null check (length(trim(name_en)) between 1 and 120),
  category        text not null check (category in ('swimming', 'water_specific', 'strength_power', 'endurance', 'other')),
  unit            text not null check (unit in ('s', 'm', 'cm', 'km_h', 'reps', 'kg', 'points')),
  better          text not null check (better in ('lower', 'higher')),
  decimals        smallint not null default 2 check (decimals between 0 and 3),
  protocol        text check (length(protocol) <= 2000),
  sort_order      smallint not null default 100,
  archived_at     timestamptz,
  created_by      uuid references public.profiles (id) default auth.uid(),
  created_at      timestamptz not null default now(),
  unique (organization_id, code)
);

create table public.ergo_sessions (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null default '00000000-0000-0000-0000-000000000000'::uuid references public.organizations (id) on delete restrict,
  team_season_id  uuid not null references public.team_seasons (id) on delete restrict,
  test_date       date not null,
  title           text check (length(title) <= 120),
  notes           text check (length(notes) <= 2000),
  created_by      uuid references public.profiles (id) default auth.uid(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index ergo_sessions_ts_date on public.ergo_sessions (team_season_id, test_date desc);
create index on public.ergo_sessions (organization_id);

create table public.ergo_session_tests (
  session_id uuid not null references public.ergo_sessions (id) on delete cascade,
  test_id    uuid not null references public.ergo_tests (id) on delete restrict,
  position   smallint not null default 0,
  primary key (session_id, test_id)
);
create index on public.ergo_session_tests (test_id);

create table public.ergo_results (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null default '00000000-0000-0000-0000-000000000000'::uuid references public.organizations (id) on delete restrict,
  team_season_id  uuid not null default '00000000-0000-0000-0000-000000000000'::uuid references public.team_seasons (id) on delete restrict,
  session_id      uuid not null references public.ergo_sessions (id) on delete cascade,
  test_id         uuid not null references public.ergo_tests (id) on delete restrict,
  athlete_id      uuid not null references public.athletes (id) on delete restrict,
  value           numeric(10,3) not null check (value >= 0 and value < 100000),
  note            text check (length(note) <= 200),
  recorded_by     uuid references public.profiles (id) default auth.uid(),
  recorded_at     timestamptz not null default now(),
  unique (session_id, test_id, athlete_id)
);
create index on public.ergo_results (athlete_id, test_id);
create index on public.ergo_results (team_season_id);
create index on public.ergo_results (organization_id);
create index on public.ergo_results (test_id);

-- -----------------------------------------------------------------------------
-- Consistency
-- -----------------------------------------------------------------------------
create trigger a0_set_org before insert or update on public.ergo_sessions
  for each row execute function app.set_org_from_team_season();
create trigger set_updated_at before update on public.ergo_sessions for each row execute function app.set_updated_at();

create or replace function app.ergo_session_tests_check()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.ergo_sessions s join public.ergo_tests t on t.organization_id = s.organization_id
    where s.id = new.session_id and t.id = new.test_id
  ) then
    raise exception 'test belongs to another organisation' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger check_org before insert or update on public.ergo_session_tests
  for each row execute function app.ergo_session_tests_check();

create or replace function app.ergo_results_check()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_date date;
begin
  select s.organization_id, s.team_season_id, s.test_date into new.organization_id, new.team_season_id, v_date
  from public.ergo_sessions s where s.id = new.session_id;
  if new.organization_id is null then
    raise exception 'unknown test session' using errcode = '23503';
  end if;
  if not exists (select 1 from public.ergo_session_tests st where st.session_id = new.session_id and st.test_id = new.test_id) then
    raise exception 'test is not part of this session' using errcode = '23514';
  end if;
  if not exists (
    select 1 from public.athlete_team_assignments a
    where a.athlete_id = new.athlete_id and a.team_season_id = new.team_season_id
      and a.starts_on <= v_date and (a.ends_on is null or a.ends_on >= v_date)
  ) then
    raise exception 'athlete is not on the team on the test date' using errcode = '23514';
  end if;
  new.recorded_by := auth.uid();
  new.recorded_at := now();
  return new;
end;
$$;
create trigger a0_check before insert or update on public.ergo_results
  for each row execute function app.ergo_results_check();
create trigger audit after insert or update or delete on public.ergo_results for each row execute function app.audit_row();

create or replace function app.ergo_session_ts(s_id uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select team_season_id from public.ergo_sessions where id = s_id;
$$;
grant execute on function app.ergo_session_ts to authenticated;

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.ergo_tests enable row level security;
alter table public.ergo_sessions enable row level security;
alter table public.ergo_session_tests enable row level security;
alter table public.ergo_results enable row level security;

create policy "members read tests" on public.ergo_tests for select to authenticated using (app.is_org_member(organization_id));
create policy "head coaches add tests" on public.ergo_tests for insert to authenticated
  with check (app.is_active_staff_in_org(organization_id, array['head_coach']::public.staff_role[]));
create policy "head coaches edit tests" on public.ergo_tests for update to authenticated
  using (app.is_active_staff_in_org(organization_id, array['head_coach']::public.staff_role[]))
  with check (app.is_active_staff_in_org(organization_id, array['head_coach']::public.staff_role[]));

create policy "read sessions" on public.ergo_sessions for select to authenticated using (app.can_view_team_season(team_season_id));
create policy "coaches create sessions" on public.ergo_sessions for insert to authenticated with check (app.can_coach_team_season(team_season_id));
create policy "coaches edit sessions" on public.ergo_sessions for update to authenticated
  using (app.can_coach_team_season(team_season_id)) with check (app.can_coach_team_season(team_season_id));
create policy "head coaches delete sessions" on public.ergo_sessions for delete to authenticated using (app.can_manage_team_season(team_season_id));

create policy "read session tests" on public.ergo_session_tests for select to authenticated
  using (app.can_view_team_season(app.ergo_session_ts(session_id)));
create policy "coaches add session tests" on public.ergo_session_tests for insert to authenticated
  with check (app.can_coach_team_season(app.ergo_session_ts(session_id)));
create policy "coaches remove session tests" on public.ergo_session_tests for delete to authenticated
  using (app.can_coach_team_season(app.ergo_session_ts(session_id)));

create policy "read results" on public.ergo_results for select to authenticated using (app.can_view_team_season(team_season_id));
create policy "coaches record results" on public.ergo_results for insert to authenticated with check (app.can_coach_team_season(team_season_id));
create policy "coaches update results" on public.ergo_results for update to authenticated
  using (app.can_coach_team_season(team_season_id)) with check (app.can_coach_team_season(team_season_id));
create policy "coaches delete results" on public.ergo_results for delete to authenticated using (app.can_coach_team_season(team_season_id));

-- -----------------------------------------------------------------------------
-- Default catalogue (performance measures only) for every organisation
-- -----------------------------------------------------------------------------
create or replace function app.seed_ergo_tests(org_id uuid)
returns void language sql security definer set search_path = '' as $$
  insert into public.ergo_tests (organization_id, code, name_el, name_en, category, unit, better, decimals, sort_order, protocol) values
    (org_id, 'swim_25_free', 'Κολύμβηση 25μ ελεύθερο', 'Swim 25 m freestyle', 'swimming', 's', 'lower', 2, 10, 'Εκκίνηση από το νερό, μέγιστη ένταση.'),
    (org_id, 'swim_50_free', 'Κολύμβηση 50μ ελεύθερο', 'Swim 50 m freestyle', 'swimming', 's', 'lower', 2, 20, 'Εκκίνηση από το νερό, μέγιστη ένταση.'),
    (org_id, 'swim_100_free', 'Κολύμβηση 100μ ελεύθερο', 'Swim 100 m freestyle', 'swimming', 's', 'lower', 2, 30, null),
    (org_id, 'swim_200_free', 'Κολύμβηση 200μ ελεύθερο', 'Swim 200 m freestyle', 'swimming', 's', 'lower', 2, 40, null),
    (org_id, 'swim_400_free', 'Κολύμβηση 400μ ελεύθερο', 'Swim 400 m freestyle', 'endurance', 's', 'lower', 2, 50, null),
    (org_id, 'swim_10x50_avg', '10×50μ ελεύθερο (μέσος χρόνος)', '10×50 m freestyle (average time)', 'endurance', 's', 'lower', 2, 60, 'Αναχώρηση κάθε 1:00. Καταγράφεται ο μέσος χρόνος.'),
    (org_id, 'swim_25_ball', '25μ με μπάλα (ντρίπλα)', '25 m swim with ball', 'water_specific', 's', 'lower', 2, 70, null),
    (org_id, 'water_jump', 'Κάθετο άλμα στο νερό', 'In-water vertical jump', 'water_specific', 'cm', 'higher', 0, 80, 'Από θέση eggbeater, μέγιστη ανύψωση σώματος.'),
    (org_id, 'shot_velocity', 'Ταχύτητα σουτ', 'Shot velocity', 'water_specific', 'km_h', 'higher', 1, 90, 'Μέτρηση με ραντάρ, από 5μ, καλύτερη από 3 προσπάθειες.'),
    (org_id, 'intermittent_swim', 'Διαλειμματικό τεστ κολύμβησης', 'Intermittent swim test', 'endurance', 'm', 'higher', 0, 100, 'Συνολική απόσταση μέχρι την εξάντληση.'),
    (org_id, 'cmj', 'Άλμα CMJ (ξηρά)', 'Countermovement jump (dryland)', 'strength_power', 'cm', 'higher', 1, 110, null),
    (org_id, 'medball_throw', 'Ρίψη ιατρικής μπάλας (3 kg)', 'Medicine ball throw (3 kg)', 'strength_power', 'm', 'higher', 2, 120, null)
  on conflict (organization_id, code) do nothing;
$$;

create or replace function app.on_organization_created()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform app.seed_drill_categories(new.id);
  perform app.seed_ergo_tests(new.id);
  return new;
end;
$$;
select app.seed_ergo_tests(id) from public.organizations;

-- Create a testing day with its battery of tests (atomic).
create or replace function public.create_ergo_session(
  p_team_season_id uuid, p_test_date date, p_title text, p_notes text, p_test_ids uuid[]
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid := gen_random_uuid();
begin
  if cardinality(coalesce(p_test_ids, '{}')) = 0 then
    raise exception 'choose at least one test' using errcode = '22023';
  end if;
  insert into public.ergo_sessions (id, team_season_id, test_date, title, notes)
  values (v_id, p_team_season_id, p_test_date, nullif(trim(p_title), ''), nullif(trim(p_notes), ''));
  insert into public.ergo_session_tests (session_id, test_id, position)
  select v_id, t.id, (t.ord - 1)::smallint from unnest(p_test_ids) with ordinality as t(id, ord);
  return v_id;
end;
$$;
revoke all on function public.create_ergo_session from public, anon;
grant execute on function public.create_ergo_session to authenticated;
