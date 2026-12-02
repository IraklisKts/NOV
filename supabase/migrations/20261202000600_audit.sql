-- =============================================================================
-- 0600 Audit log (append-only, written only by triggers)
-- See docs/03-database.md §5.9
-- =============================================================================

create table public.audit_log (
  id              bigint generated always as identity primary key,
  organization_id uuid references public.organizations (id) on delete set null,
  table_name      text not null,
  record_id       text not null,
  action          text not null,
  actor_id        uuid,
  occurred_at     timestamptz not null default now(),
  changed_fields  text[],
  old_values      jsonb,
  new_values      jsonb
);
create index on public.audit_log (organization_id, occurred_at desc);
create index on public.audit_log (table_name, record_id);

create or replace function app.audit_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  v_new jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
  v_row jsonb := coalesce(v_new, v_old);
  v_changed text[];
  v_record_id text;
begin
  if tg_op = 'UPDATE' then
    select array_agg(k) into v_changed
    from jsonb_object_keys(v_new) as k
    where v_new -> k is distinct from v_old -> k and k not in ('updated_at', 'search_text');
    if v_changed is null then
      return null; -- nothing meaningful changed
    end if;
  end if;

  v_record_id := coalesce(
    v_row ->> 'id',
    concat_ws(':', v_row ->> 'session_id', v_row ->> 'match_plan_id', v_row ->> 'athlete_id')
  );

  insert into public.audit_log (organization_id, table_name, record_id, action, actor_id, changed_fields, old_values, new_values)
  values ((v_row ->> 'organization_id')::uuid, tg_table_name, v_record_id, lower(tg_op), auth.uid(), v_changed, v_old, v_new);
  return null;
end;
$$;

create trigger audit after insert or update or delete on public.organization_members for each row execute function app.audit_row();
create trigger audit after insert or update or delete on public.team_staff for each row execute function app.audit_row();
create trigger audit after insert or update or delete on public.athletes for each row execute function app.audit_row();
create trigger audit after insert or update or delete on public.athlete_team_assignments for each row execute function app.audit_row();
create trigger audit after insert or update or delete on public.training_attendance for each row execute function app.audit_row();
create trigger audit after insert or update or delete on public.matches for each row execute function app.audit_row();
create trigger audit after insert or update or delete on public.match_plans for each row execute function app.audit_row();
create trigger audit after insert or update or delete on public.competitions for each row execute function app.audit_row();

alter table public.audit_log enable row level security;
create policy "org admins read audit log" on public.audit_log for select to authenticated
  using (organization_id is not null and app.is_org_admin(organization_id));
-- No insert/update/delete policies: only the security-definer trigger writes.
revoke insert, update, delete, truncate on public.audit_log from authenticated, anon;

grant execute on all functions in schema app to authenticated;
