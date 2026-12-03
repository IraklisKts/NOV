-- =============================================================================
-- 2000 Ergometric targets per test and age group (club standards)
--  target_value: the standard athletes of that age group aim for
--  basic_value : optional minimum acceptable level (on the "worse" side)
-- =============================================================================

create table public.ergo_targets (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null default '00000000-0000-0000-0000-000000000000'::uuid references public.organizations (id) on delete restrict,
  test_id         uuid not null references public.ergo_tests (id) on delete cascade,
  age_group_id    uuid not null references public.age_groups (id) on delete cascade,
  target_value    numeric(10,3) not null check (target_value >= 0 and target_value < 100000),
  basic_value     numeric(10,3) check (basic_value >= 0 and basic_value < 100000),
  updated_by      uuid references public.profiles (id) default auth.uid(),
  updated_at      timestamptz not null default now(),
  unique (test_id, age_group_id)
);
create index on public.ergo_targets (organization_id);
create index on public.ergo_targets (age_group_id);

create or replace function app.ergo_targets_check()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_better text;
begin
  select t.organization_id, t.better into new.organization_id, v_better from public.ergo_tests t where t.id = new.test_id;
  if new.organization_id is null then
    raise exception 'unknown test' using errcode = '23503';
  end if;
  if not exists (select 1 from public.age_groups g where g.id = new.age_group_id and g.organization_id = new.organization_id) then
    raise exception 'age group belongs to another organisation' using errcode = '23514';
  end if;
  if new.basic_value is not null and (
       (v_better = 'lower' and new.basic_value < new.target_value) or
       (v_better = 'higher' and new.basic_value > new.target_value)) then
    raise exception 'the minimum must be easier than the target' using errcode = '23514';
  end if;
  new.updated_by := auth.uid();
  new.updated_at := now();
  return new;
end;
$$;
create trigger a0_check before insert or update on public.ergo_targets
  for each row execute function app.ergo_targets_check();

alter table public.ergo_targets enable row level security;
create policy "members read targets" on public.ergo_targets for select to authenticated using (app.is_org_member(organization_id));
create policy "head coaches add targets" on public.ergo_targets for insert to authenticated
  with check (app.is_active_staff_in_org(organization_id, array['head_coach']::public.staff_role[]));
create policy "head coaches edit targets" on public.ergo_targets for update to authenticated
  using (app.is_active_staff_in_org(organization_id, array['head_coach']::public.staff_role[]))
  with check (app.is_active_staff_in_org(organization_id, array['head_coach']::public.staff_role[]));
create policy "head coaches delete targets" on public.ergo_targets for delete to authenticated
  using (app.is_active_staff_in_org(organization_id, array['head_coach']::public.staff_role[]));
