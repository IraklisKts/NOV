-- =============================================================================
-- Moving athletes between teams, and adding many at once.
--
-- An athlete can belong to several team seasons at the same time (e.g. Κορασίδες and
-- Νεάνιδες). These functions make the common changes one step:
--   * add_athletes_to_team_season: add several athletes (they stay in their other teams)
--   * move_athletes: end the given assignments and start them in another team season,
--     keeping roster role and cap number; history is kept (the old row gets ends_on)
-- Both are security invoker: the caller's RLS decides (managers of the source AND the
-- target team season). A move that the caller may not complete is rolled back entirely.
-- One open assignment per athlete per team season is now enforced.
-- =============================================================================

create unique index assignments_one_open_per_team
  on public.athlete_team_assignments (athlete_id, team_season_id) where ends_on is null;

create or replace function public.add_athletes_to_team_season(
  p_team_season_id uuid,
  p_athlete_ids    uuid[],
  p_role           public.roster_role default 'regular'
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  n integer;
begin
  insert into public.athlete_team_assignments (athlete_id, team_season_id, roster_role, cap_number)
  select a.id, p_team_season_id, p_role, a.default_cap_number
  from public.athletes a
  where a.id = any (p_athlete_ids)
    and a.archived_at is null
    and not exists (
      select 1 from public.athlete_team_assignments x
      where x.athlete_id = a.id and x.team_season_id = p_team_season_id and x.ends_on is null
    );
  get diagnostics n = row_count;
  return n;
end;
$$;

create or replace function public.move_athletes(
  p_assignment_ids        uuid[],
  p_target_team_season_id uuid,
  p_on                    date default current_date
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  r public.athlete_team_assignments%rowtype;
  n integer := 0;
begin
  for r in
    select * from public.athlete_team_assignments
    where id = any (p_assignment_ids) and ends_on is null and team_season_id <> p_target_team_season_id
    for update
  loop
    update public.athlete_team_assignments
       set ends_on = greatest(r.starts_on, p_on - 1)
     where id = r.id;
    if not found then
      raise exception 'not allowed to change this assignment' using errcode = '42501';
    end if;
    insert into public.athlete_team_assignments (athlete_id, team_season_id, roster_role, cap_number, starts_on)
    select r.athlete_id, p_target_team_season_id, r.roster_role, r.cap_number, p_on
    where not exists (
      select 1 from public.athlete_team_assignments x
      where x.athlete_id = r.athlete_id and x.team_season_id = p_target_team_season_id and x.ends_on is null
    );
    n := n + 1;
  end loop;
  -- rows the caller can see but may not change are skipped by FOR UPDATE: if any requested
  -- assignment is still open, refuse the whole move (the transaction rolls back)
  if exists (
    select 1 from public.athlete_team_assignments
    where id = any (p_assignment_ids) and ends_on is null and team_season_id <> p_target_team_season_id
  ) then
    raise exception 'not allowed to move some of these athletes' using errcode = '42501';
  end if;
  return n;
end;
$$;

revoke all on function public.add_athletes_to_team_season(uuid, uuid[], public.roster_role) from public, anon;
revoke all on function public.move_athletes(uuid[], uuid, date) from public, anon;
grant execute on function public.add_athletes_to_team_season(uuid, uuid[], public.roster_role) to authenticated;
grant execute on function public.move_athletes(uuid[], uuid, date) to authenticated;
