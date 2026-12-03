-- =============================================================================
-- Private calendar feed (iCal) for staff.
--
-- A staff member can create ONE secret feed link that calendar apps (Google,
-- Apple, Outlook) poll without a session. Only a SHA-256 hash of the token is
-- stored; the plain token is returned once, at creation. The feed is read-only,
-- revocable, and contains team schedule data only (sessions and matches of the
-- teams the user currently coaches) — no athlete data. See ADR in docs/00.
-- =============================================================================

create table public.calendar_feeds (
  user_id      uuid primary key references public.profiles (id) on delete cascade,
  token_hash   text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_at   timestamptz not null default now(),
  last_used_at timestamptz
);

alter table public.calendar_feeds enable row level security;

-- Users see and revoke their own link. Creation goes through the RPC below
-- (no insert/update policy), so the token is always server-generated.
create policy calendar_feeds_select on public.calendar_feeds
  for select to authenticated using (user_id = auth.uid());
create policy calendar_feeds_delete on public.calendar_feeds
  for delete to authenticated using (user_id = auth.uid());

revoke all on public.calendar_feeds from anon;
grant select, delete on public.calendar_feeds to authenticated;

-- Creates or replaces the caller's feed and returns the new plain token.
create or replace function public.create_calendar_feed()
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_token text;
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.calendar_feeds (user_id, token_hash)
  values (auth.uid(), encode(extensions.digest(v_token, 'sha256'), 'hex'))
  on conflict (user_id) do update
    set token_hash = excluded.token_hash, created_at = now(), last_used_at = null;
  return v_token;
end;
$$;
revoke all on function public.create_calendar_feed from public, anon;
grant execute on function public.create_calendar_feed to authenticated;

-- The feed itself: callable without a session, authorised by the token only.
-- Returns events from 30 days back to 180 days ahead for the team-seasons the
-- token's owner is CURRENTLY active staff of (active club membership, season
-- not archived). An unknown token returns no rows.
create or replace function public.calendar_feed(p_token text)
returns table (
  kind       text,
  id         uuid,
  starts_at  timestamptz,
  ends_at    timestamptz,
  status     text,
  title      text,
  team       text,
  location   text,
  updated_at timestamptz
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then
    return;
  end if;
  update public.calendar_feeds f
     set last_used_at = now()
   where f.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
  returning f.user_id into v_user;
  if v_user is null then
    return;
  end if;

  return query
  with my_ts as (
    select distinct ts.id, t.name as team
    from public.team_staff s
    join public.team_seasons ts on ts.id = s.team_season_id
    join public.teams t on t.id = ts.team_id
    join public.seasons se on se.id = ts.season_id
    join public.organization_members m
      on m.organization_id = s.organization_id and m.user_id = s.user_id and m.status = 'active'
    where s.user_id = v_user
      and (s.ends_on is null or s.ends_on >= current_date)
      and se.status <> 'archived'
  )
  select 'training'::text, x.id, x.starts_at, x.ends_at, x.status::text, x.title, my_ts.team, v.name, x.updated_at
  from public.training_sessions x
  join my_ts on my_ts.id = x.team_season_id
  left join public.venues v on v.id = x.venue_id
  where x.starts_at >= now() - interval '30 days' and x.starts_at < now() + interval '180 days'
  union all
  select 'match'::text, x.id, x.starts_at, x.starts_at + interval '90 minutes', x.status::text,
         coalesce(o.short_name, o.club_name), my_ts.team, coalesce(v.name, x.venue_text), x.updated_at
  from public.matches x
  join my_ts on my_ts.id = x.team_season_id
  join public.opponents o on o.id = x.opponent_id
  left join public.venues v on v.id = x.venue_id
  where x.starts_at >= now() - interval '30 days' and x.starts_at < now() + interval '180 days'
  order by 3;
end;
$$;
revoke all on function public.calendar_feed from public;
grant execute on function public.calendar_feed to anon, authenticated;
