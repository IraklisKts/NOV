-- =============================================================================
-- 1900 Training improvements
--  * focus areas per session (drives the training-load view)
--  * coach's rating of how the session went (1–5), team-level only
--  * copy_training_week: duplicate a week's sessions (with their plan blocks)
-- No new personal data: everything here describes sessions, not athletes.
-- =============================================================================

create or replace function app.valid_training_focus(f text[])
returns boolean language sql immutable set search_path = '' as $$
  select cardinality(f) <= 6
     and f <@ array['swimming', 'technique', 'tactics', 'shooting', 'physical', 'game', 'goalkeeping', 'recovery']::text[];
$$;

alter table public.training_sessions
  add column focus text[] not null default '{}' check (app.valid_training_focus(focus)),
  add column rating smallint check (rating between 1 and 5);

/**
 * Copies the sessions (and plan blocks) of the week starting p_from_monday to
 * the week starting p_to_monday, keeping local (Athens) weekday and time.
 * Cancelled sessions are skipped; attendance, notes and ratings are not copied.
 * Runs as the caller, so RLS decides (coaches of the team season).
 */
create or replace function public.copy_training_week(p_team_season_id uuid, p_from_monday date, p_to_monday date)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_tz constant text := 'Europe/Athens';
  v_days integer := p_to_monday - p_from_monday;
  v_count integer := 0;
  s record;
  v_new uuid;
begin
  if extract(isodow from p_from_monday) <> 1 or extract(isodow from p_to_monday) <> 1 or v_days = 0 then
    raise exception 'weeks must start on Monday and differ' using errcode = '22023';
  end if;
  if not app.can_coach_team_season(p_team_season_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  for s in
    select * from public.training_sessions
    where team_season_id = p_team_season_id
      and status <> 'cancelled'
      and (starts_at at time zone v_tz)::date >= p_from_monday
      and (starts_at at time zone v_tz)::date < p_from_monday + 7
    order by starts_at
  loop
    v_new := gen_random_uuid();
    insert into public.training_sessions (id, organization_id, team_season_id, venue_id, starts_at, ends_at, title, objectives,
                                          description, intensity, focus)
    values (v_new, s.organization_id, s.team_season_id, s.venue_id,
            ((s.starts_at at time zone v_tz) + make_interval(days => v_days)) at time zone v_tz,
            ((s.ends_at at time zone v_tz) + make_interval(days => v_days)) at time zone v_tz,
            s.title, s.objectives, s.description, s.intensity, s.focus);
    insert into public.session_blocks (session_id, position, title, minutes, drill_id, notes)
    select v_new, b.position, b.title, b.minutes, b.drill_id, b.notes
    from public.session_blocks b where b.session_id = s.id;
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;
revoke all on function public.copy_training_week from public, anon;
grant execute on function public.copy_training_week to authenticated;
