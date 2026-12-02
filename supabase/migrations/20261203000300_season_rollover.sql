-- =============================================================================
-- 1000 Season rollover: create a team's next team season, optionally copying
-- current staff and roster. History is kept: copied roster assignments in the
-- old team season are closed at the old season's end date.
-- Club admins only. Age eligibility is NOT checked here (it is per competition).
-- =============================================================================

create or replace function public.rollover_team_season(
  p_from_team_season_id uuid,
  p_to_season_id        uuid,
  p_copy_staff          boolean default true,
  p_copy_roster         boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_from     public.team_seasons;
  v_old_end  date;
  v_new_start date;
  v_new_id   uuid := gen_random_uuid();
  v_staff    integer := 0;
  v_roster   integer := 0;
begin
  select * into v_from from public.team_seasons where id = p_from_team_season_id;
  if not found then
    raise exception 'unknown team season' using errcode = 'P0002';
  end if;
  if auth.uid() is null or not app.is_org_admin(v_from.organization_id) then
    raise exception 'only club admins can roll a team over' using errcode = '42501';
  end if;
  select starts_on into v_new_start from public.seasons
   where id = p_to_season_id and organization_id = v_from.organization_id;
  if v_new_start is null then
    raise exception 'target season not found in this organisation' using errcode = '23514';
  end if;
  if p_to_season_id = v_from.season_id then
    raise exception 'target season must differ from the source season' using errcode = '23514';
  end if;
  select ends_on into v_old_end from public.seasons where id = v_from.season_id;

  insert into public.team_seasons (id, organization_id, team_id, season_id, label, default_venue_id)
  values (v_new_id, v_from.organization_id, v_from.team_id, p_to_season_id, v_from.label, v_from.default_venue_id);

  if p_copy_staff then
    insert into public.team_staff (team_season_id, user_id, role, starts_on)
    select v_new_id, s.user_id, s.role, v_new_start
    from public.team_staff s
    join public.organization_members m on m.organization_id = s.organization_id and m.user_id = s.user_id and m.status = 'active'
    where s.team_season_id = p_from_team_season_id and (s.ends_on is null or s.ends_on >= v_old_end);
    get diagnostics v_staff = row_count;
  end if;

  if p_copy_roster then
    insert into public.athlete_team_assignments (athlete_id, team_season_id, roster_role, cap_number, starts_on)
    select a.athlete_id, v_new_id, a.roster_role, a.cap_number, v_new_start
    from public.athlete_team_assignments a
    join public.athletes ath on ath.id = a.athlete_id
    where a.team_season_id = p_from_team_season_id
      and a.ends_on is null
      and ath.archived_at is null
      and ath.status <> 'left_club';
    get diagnostics v_roster = row_count;

    update public.athlete_team_assignments
       set ends_on = greatest(starts_on, v_old_end)
     where team_season_id = p_from_team_season_id and ends_on is null
       and athlete_id in (select athlete_id from public.athlete_team_assignments where team_season_id = v_new_id);
  end if;

  return jsonb_build_object('team_season_id', v_new_id, 'staff', v_staff, 'roster', v_roster);
end;
$$;
revoke all on function public.rollover_team_season from public, anon;
grant execute on function public.rollover_team_season to authenticated;
