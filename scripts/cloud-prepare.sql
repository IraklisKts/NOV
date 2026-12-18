-- Runs in the cloud database right after the local data is loaded (scripts/cloud-restore.mjs),
-- inside the same transaction. No personal data in this file.

-- 1. Synthetic development accounts (@example.test, passwords published in docs/development.md)
--    must never sign in online. Rows stay (other records reference them) but the accounts
--    lose their address, password, sessions, memberships and platform rights.
create temporary table synthetic_users on commit drop as
  select id from auth.users where email like '%@example.test';

delete from public.platform_admins where user_id in (select id from synthetic_users);
delete from public.organization_members where user_id in (select id from synthetic_users);
delete from auth.mfa_factors where user_id in (select id from synthetic_users);
delete from auth.sessions where user_id in (select id from synthetic_users);
delete from auth.refresh_tokens where user_id::text in (select id::text from synthetic_users);
delete from auth.identities where user_id in (select id from synthetic_users);
update auth.users
   set email = 'disabled-' || id || '@disabled.invalid',
       encrypted_password = '',
       banned_until = 'infinity',
       raw_user_meta_data = '{}'::jsonb
 where id in (select id from synthetic_users);

-- 2. Production settings (docs/00-README.md, decision 2026-12-18)
update public.platform_settings set value = 'true'  where key = 'require_admin_mfa';
update public.platform_settings set value = 'false' where key = 'ai_assistant_enabled';

-- 3. Report
select (select count(*) from synthetic_users) as synthetic_accounts_disabled,
       (select count(*) from auth.users where banned_until is null) as active_accounts,
       (select count(*) from public.athletes) as athletes;
