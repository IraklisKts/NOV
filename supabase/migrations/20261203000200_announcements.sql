-- =============================================================================
-- 0900 Announcements (staff audience in Phase 1)
-- No targets = whole organisation (club admins only). With targets = only the
-- staff of those team seasons (head coaches may target their own).
-- Created only through public.publish_announcement (atomic with its targets).
-- =============================================================================

create table public.announcements (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  title           text not null check (length(trim(title)) between 1 and 160),
  body            text not null check (length(trim(body)) between 1 and 5000),
  pinned          boolean not null default false,
  published_at    timestamptz not null default now(),
  expires_at      timestamptz,
  author_id       uuid references public.profiles (id) default auth.uid(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (expires_at is null or expires_at > published_at)
);
create index on public.announcements (organization_id, published_at desc);
create index on public.announcements (author_id);

create table public.announcement_targets (
  announcement_id uuid not null references public.announcements (id) on delete cascade,
  team_season_id  uuid not null references public.team_seasons (id) on delete cascade,
  primary key (announcement_id, team_season_id)
);
create index on public.announcement_targets (team_season_id);

create trigger set_updated_at before update on public.announcements for each row execute function app.set_updated_at();
create trigger immutable_org before update on public.announcements for each row execute function app.prevent_organization_change();
create trigger audit after insert or update or delete on public.announcements for each row execute function app.audit_row();

create or replace function app.can_view_announcement(a_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.announcements a
    where a.id = a_id
      and (
        app.is_org_admin(a.organization_id)
        or a.author_id = auth.uid()
        or (
          app.is_org_member(a.organization_id)
          and a.published_at <= now()
          and (a.expires_at is null or a.expires_at > now())
          and (
            not exists (select 1 from public.announcement_targets t where t.announcement_id = a.id)
            or exists (
              select 1 from public.announcement_targets t
              where t.announcement_id = a.id and app.can_view_team_season(t.team_season_id)
            )
          )
        )
      )
  );
$$;
grant execute on function app.can_view_announcement to authenticated;

alter table public.announcements enable row level security;
alter table public.announcement_targets enable row level security;

create policy "read visible announcements" on public.announcements
  for select to authenticated using (app.can_view_announcement(id));
create policy "authors and admins update announcements" on public.announcements
  for update to authenticated
  using (author_id = (select auth.uid()) or app.is_org_admin(organization_id))
  with check (author_id = (select auth.uid()) or app.is_org_admin(organization_id));
create policy "authors and admins delete announcements" on public.announcements
  for delete to authenticated
  using (author_id = (select auth.uid()) or app.is_org_admin(organization_id));
-- No insert policy: only publish_announcement() creates rows.

create policy "read targets of visible announcements" on public.announcement_targets
  for select to authenticated using (app.can_view_announcement(announcement_id));
-- No insert/update/delete policies on targets (set once by the RPC; deleted by cascade).

create or replace function public.publish_announcement(
  p_organization_id uuid,
  p_title           text,
  p_body            text,
  p_pinned          boolean default false,
  p_expires_at      timestamptz default null,
  p_team_season_ids uuid[] default '{}'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := gen_random_uuid();
  v_ts uuid;
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if cardinality(coalesce(p_team_season_ids, '{}')) = 0 then
    if not app.is_org_admin(p_organization_id) then
      raise exception 'only club admins can post to the whole club' using errcode = '42501';
    end if;
  else
    foreach v_ts in array p_team_season_ids loop
      if app.team_season_org(v_ts) is distinct from p_organization_id or not app.can_manage_team_season(v_ts) then
        raise exception 'not allowed to post to this team season' using errcode = '42501';
      end if;
    end loop;
  end if;

  insert into public.announcements (id, organization_id, title, body, pinned, expires_at, author_id)
  values (v_id, p_organization_id, trim(p_title), trim(p_body), coalesce(p_pinned, false), p_expires_at, auth.uid());

  insert into public.announcement_targets (announcement_id, team_season_id)
  select v_id, unnest(coalesce(p_team_season_ids, '{}'));

  return v_id;
end;
$$;
revoke all on function public.publish_announcement from public, anon;
grant execute on function public.publish_announcement to authenticated;
