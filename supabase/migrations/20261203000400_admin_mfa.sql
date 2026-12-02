-- =============================================================================
-- 1100 Admin rights require MFA (ADR 0009)
-- Club admin and platform admin privileges apply only when the session has
-- authenticator assurance level 2 (password + verified TOTP). At aal1 an admin
-- keeps only the rights of an ordinary member / staff role. This is enforced in
-- every RLS policy and RPC, because they all go through these two helpers.
-- =============================================================================

create or replace function app.session_is_aal2()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2';
$$;

create or replace function app.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app.session_is_aal2()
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
    app.session_is_aal2() and exists (
      select 1 from public.organization_members m
      where m.organization_id = org_id
        and m.user_id = auth.uid()
        and m.role = 'club_admin'
        and m.status = 'active'
    )
  );
$$;

-- Platform admins may see their own row even before MFA (so the app knows to ask for it).
create policy "platform admins read own row" on public.platform_admins
  for select to authenticated using (user_id = (select auth.uid()));

grant execute on function app.session_is_aal2 to authenticated;
