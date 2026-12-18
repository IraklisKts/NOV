-- =============================================================================
-- Explicit table privileges for the API roles.
--
-- The local Supabase stack grants anon / authenticated / service_role full table
-- privileges in `public` by default, and access is decided by RLS. New hosted
-- projects no longer do this automatically, so on the cloud database every query
-- of a signed-in user was denied. This migration states the same privileges
-- explicitly (a no-op locally) and keeps the narrower grants made earlier:
--   * audit_log: read-only for anon / authenticated (writes only through triggers)
--   * calendar_feeds: no table access for anon (the feed is a security definer function)
-- Function privileges are unchanged (several functions are deliberately revoked from anon).
-- =============================================================================

grant usage on schema public to anon, authenticated, service_role;

grant all on all tables in schema public to anon, authenticated, service_role;
grant all on all sequences in schema public to anon, authenticated, service_role;

revoke insert, update, delete, truncate on public.audit_log from anon, authenticated;
revoke all on public.calendar_feeds from anon;

-- Tables and sequences created by later migrations get the same privileges
alter default privileges for role postgres in schema public
  grant all on tables to anon, authenticated, service_role;
alter default privileges for role postgres in schema public
  grant all on sequences to anon, authenticated, service_role;
