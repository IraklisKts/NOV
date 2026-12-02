-- =============================================================================
-- 0700 Derived tenant columns
-- organization_id / team_season_id on these tables are always overwritten by
-- BEFORE triggers from the parent row. A sentinel default lets clients omit
-- them; the trigger replaces it before constraints and RLS checks run, and the
-- foreign key makes any un-replaced sentinel fail loudly.
-- =============================================================================

do $$
declare
  sentinel constant text := '''00000000-0000-0000-0000-000000000000''::uuid';
  t text;
begin
  foreach t in array array[
    'team_seasons', 'team_staff', 'athlete_team_assignments',
    'training_series', 'training_sessions', 'training_session_staff', 'training_attendance', 'session_notes',
    'competitions', 'matches', 'match_plans', 'match_plan_players'
  ] loop
    execute format('alter table public.%I alter column organization_id set default %s', t, sentinel);
  end loop;

  foreach t in array array[
    'training_session_staff', 'training_attendance', 'session_notes', 'match_plans', 'match_plan_players'
  ] loop
    execute format('alter table public.%I alter column team_season_id set default %s', t, sentinel);
  end loop;
end;
$$;
