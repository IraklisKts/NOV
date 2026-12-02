-- =============================================================================
-- 1500 Admin MFA becomes a platform switch (product owner decision 2026-12-05:
-- OFF during the synthetic-data pilot). When ON, club/platform admin rights
-- require an aal2 session exactly as before (migration 1100).
-- Turn on:  update public.platform_settings set value = 'true' where key = 'require_admin_mfa';
-- =============================================================================

create table public.platform_settings (
  key        text primary key check (key ~ '^[a-z0-9_]{1,60}$'),
  value      jsonb not null,
  updated_at timestamptz not null default now()
);
insert into public.platform_settings (key, value) values ('require_admin_mfa', 'false');

alter table public.platform_settings enable row level security;
-- Readable by any signed-in user (the app needs to know whether to ask for MFA).
create policy "signed-in users read platform settings" on public.platform_settings for select to authenticated using (true);
-- Changes only via SQL / service role (no update policy).

create or replace function app.admin_mfa_required()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select (value)::text = 'true' from public.platform_settings where key = 'require_admin_mfa'), true);
$$;

create or replace function app.admin_assurance_ok()
returns boolean
language sql
stable
set search_path = ''
as $$
  select not app.admin_mfa_required() or app.session_is_aal2();
$$;

create or replace function app.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app.admin_assurance_ok()
     and exists (select 1 from public.platform_admins pa where pa.user_id = auth.uid());
$$;

create or replace function app.is_org_admin(org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app.is_super_admin() or (
    app.admin_assurance_ok() and exists (
      select 1 from public.organization_members m
      where m.organization_id = org_id
        and m.user_id = auth.uid()
        and m.role = 'club_admin'
        and m.status = 'active'
    )
  );
$$;

grant execute on function app.admin_mfa_required, app.admin_assurance_ok to authenticated;
