-- =============================================================================
-- NOV AI Sports Science Assistant: Phase A (knowledge assistant, no athlete data)
-- See docs/ai/AI_ARCHITECTURE.md §7, AI_KNOWLEDGE_BASE.md §3, AI_TOOLS_AND_PERMISSIONS.md §6.
--
--   * platform switch `ai_assistant_enabled` (off by default = kill switch)
--   * ai_conversations / ai_messages: owner-only history (content holds no athlete names)
--   * ai_tool_calls: append-only log of every tool call and permission decision
--   * kb_sources / kb_notes: scientific references (verified metadata) and coaching notes
--   * search_knowledge(): accent-insensitive full-text search (security invoker → RLS)
-- Embeddings (pgvector) are deferred until the provider is chosen (decision AI-5).
-- =============================================================================

insert into public.platform_settings (key, value) values ('ai_assistant_enabled', 'false')
on conflict (key) do nothing;

create or replace function app.ai_enabled()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select (value)::text = 'true' from public.platform_settings where key = 'ai_assistant_enabled'), false);
$$;

-- -----------------------------------------------------------------------------
-- Conversations
-- -----------------------------------------------------------------------------
create table public.ai_conversations (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  owner_id        uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  context         text not null check (context in ('coach', 'athlete', 'planner', 'sleep', 'match', 'research', 'phd')),
  team_season_id  uuid references public.team_seasons (id) on delete set null,
  title           text check (length(title) <= 200),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index ai_conversations_owner_idx on public.ai_conversations (owner_id, updated_at desc);
create trigger set_updated_at before update on public.ai_conversations for each row execute function app.set_updated_at();
create trigger immutable_org before update on public.ai_conversations for each row execute function app.prevent_organization_change();

alter table public.ai_conversations enable row level security;
create policy ai_conversations_select on public.ai_conversations for select to authenticated
  using (owner_id = auth.uid());
create policy ai_conversations_insert on public.ai_conversations for insert to authenticated
  with check (
    owner_id = auth.uid()
    and app.ai_enabled()
    and app.is_active_staff_in_org(organization_id)
    and (team_season_id is null or app.can_view_team_season(team_season_id))
  );
create policy ai_conversations_update on public.ai_conversations for update to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid() and (team_season_id is null or app.can_view_team_season(team_season_id)));
create policy ai_conversations_delete on public.ai_conversations for delete to authenticated
  using (owner_id = auth.uid());

-- -----------------------------------------------------------------------------
-- Messages: the API conversation (content blocks) in order. Append-only.
-- -----------------------------------------------------------------------------
create table public.ai_messages (
  id              bigint generated always as identity primary key,
  conversation_id uuid not null references public.ai_conversations (id) on delete cascade,
  role            text not null check (role in ('user', 'assistant', 'system')),
  content         jsonb not null check (jsonb_typeof(content) = 'array'),
  model           text check (length(model) <= 80),
  usage           jsonb,
  created_at      timestamptz not null default now()
);
create index ai_messages_conversation_idx on public.ai_messages (conversation_id, id);

alter table public.ai_messages enable row level security;
create policy ai_messages_select on public.ai_messages for select to authenticated
  using (exists (select 1 from public.ai_conversations c where c.id = conversation_id and c.owner_id = auth.uid()));
create policy ai_messages_insert on public.ai_messages for insert to authenticated
  with check (
    app.ai_enabled()
    and exists (select 1 from public.ai_conversations c where c.id = conversation_id and c.owner_id = auth.uid())
  );
-- no update / delete policies: messages are removed only with their conversation

-- -----------------------------------------------------------------------------
-- Tool calls: accountability log. Append-only; kept when a conversation is deleted.
-- -----------------------------------------------------------------------------
create table public.ai_tool_calls (
  id              bigint generated always as identity primary key,
  organization_id uuid not null references public.organizations (id) on delete restrict,
  conversation_id uuid references public.ai_conversations (id) on delete set null,
  actor_id        uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  context         text not null check (context in ('coach', 'athlete', 'planner', 'sleep', 'match', 'research', 'phd')),
  tool            text not null check (tool ~ '^[a-z0-9_]{1,64}$'),
  input           jsonb,
  allowed         boolean not null,
  denial_reason   text check (length(denial_reason) <= 200),
  result_summary  jsonb,
  duration_ms     integer check (duration_ms >= 0),
  created_at      timestamptz not null default now()
);
create index ai_tool_calls_actor_idx on public.ai_tool_calls (actor_id, created_at desc);
create index ai_tool_calls_org_idx on public.ai_tool_calls (organization_id, created_at desc);

alter table public.ai_tool_calls enable row level security;
create policy ai_tool_calls_select on public.ai_tool_calls for select to authenticated
  using (actor_id = auth.uid() or app.is_org_admin(organization_id));
create policy ai_tool_calls_insert on public.ai_tool_calls for insert to authenticated
  with check (actor_id = auth.uid() and app.is_active_staff_in_org(organization_id));
-- no update / delete policies

-- -----------------------------------------------------------------------------
-- Knowledge base: scientific references
-- -----------------------------------------------------------------------------
create table public.kb_sources (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  kind            text not null default 'article'
                  check (kind in ('article', 'review', 'meta_analysis', 'position_stand', 'book_chapter', 'thesis', 'guideline', 'web', 'other')),
  title           text not null check (length(trim(title)) between 1 and 1000),
  authors         jsonb not null default '[]'::jsonb check (jsonb_typeof(authors) = 'array'),
  year            smallint check (year between 1800 and 2100),
  journal         text check (length(journal) <= 300),
  volume          text check (length(volume) <= 40),
  issue           text check (length(issue) <= 40),
  pages           text check (length(pages) <= 40),
  doi             text check (doi = lower(doi) and doi ~ '^10\.\d{4,9}/\S+$'),
  pmid            text check (pmid ~ '^\d{1,10}$'),
  pmcid           text check (pmcid ~ '^PMC\d{1,10}$'),
  url             text check (length(url) <= 1000),
  abstract        text check (length(abstract) <= 20000),
  language        text check (length(language) <= 10),
  is_open_access  boolean,
  verified_by     text check (verified_by in ('crossref', 'pubmed', 'europepmc', 'manual')),
  verified_at     timestamptz,
  visibility      text not null default 'organization' check (visibility in ('organization', 'private')),
  note            text check (length(note) <= 5000),
  tags            text[] not null default '{}',
  created_by      uuid not null default auth.uid() references public.profiles (id) on delete restrict,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  search          tsvector generated always as (
                    to_tsvector('simple', app.normalize_search(
                      title || ' ' || coalesce(abstract, '') || ' ' || coalesce(journal, '') || ' ' || authors::text || ' ' || coalesce(note, '')))
                  ) stored,
  check ((verified_at is null) = (verified_by is null))
);
create unique index kb_sources_doi_uq on public.kb_sources (organization_id, doi) where doi is not null;
create unique index kb_sources_pmid_uq on public.kb_sources (organization_id, pmid) where pmid is not null;
create index kb_sources_search_idx on public.kb_sources using gin (search);
create trigger set_updated_at before update on public.kb_sources for each row execute function app.set_updated_at();
create trigger immutable_org before update on public.kb_sources for each row execute function app.prevent_organization_change();
create trigger audit after insert or update or delete on public.kb_sources for each row execute function app.audit_row();

alter table public.kb_sources enable row level security;
create policy kb_sources_select on public.kb_sources for select to authenticated
  using (app.is_org_member(organization_id) and (visibility = 'organization' or created_by = auth.uid()));
create policy kb_sources_insert on public.kb_sources for insert to authenticated
  with check (created_by = auth.uid() and app.is_active_staff_in_org(organization_id));
create policy kb_sources_update on public.kb_sources for update to authenticated
  using (created_by = auth.uid() or app.is_org_admin(organization_id))
  with check (app.is_active_staff_in_org(organization_id));
create policy kb_sources_delete on public.kb_sources for delete to authenticated
  using (created_by = auth.uid() or app.is_org_admin(organization_id));

-- -----------------------------------------------------------------------------
-- Knowledge base: coaching notes (the head coach's own knowledge, attributed)
-- -----------------------------------------------------------------------------
create table public.kb_notes (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  author_id       uuid not null default auth.uid() references public.profiles (id) on delete restrict,
  title           text not null check (length(trim(title)) between 1 and 200),
  body            text not null check (length(trim(body)) between 1 and 20000),
  tags            text[] not null default '{}',
  visibility      text not null default 'organization' check (visibility in ('organization', 'private')),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  search          tsvector generated always as (to_tsvector('simple', app.normalize_search(title || ' ' || body))) stored
);
create index kb_notes_search_idx on public.kb_notes using gin (search);
create trigger set_updated_at before update on public.kb_notes for each row execute function app.set_updated_at();
create trigger immutable_org before update on public.kb_notes for each row execute function app.prevent_organization_change();
create trigger audit after insert or update or delete on public.kb_notes for each row execute function app.audit_row();

alter table public.kb_notes enable row level security;
create policy kb_notes_select on public.kb_notes for select to authenticated
  using (app.is_org_member(organization_id) and (visibility = 'organization' or author_id = auth.uid()));
create policy kb_notes_insert on public.kb_notes for insert to authenticated
  with check (author_id = auth.uid() and app.is_active_staff_in_org(organization_id));
create policy kb_notes_update on public.kb_notes for update to authenticated
  using (author_id = auth.uid())
  with check (author_id = auth.uid());
create policy kb_notes_delete on public.kb_notes for delete to authenticated
  using (author_id = auth.uid() or app.is_org_admin(organization_id));

-- -----------------------------------------------------------------------------
-- Full-text search over the knowledge base (runs with the caller's RLS)
-- -----------------------------------------------------------------------------
create or replace function public.search_knowledge(p_org uuid, p_query text, p_limit integer default 8)
returns table (kind text, id uuid, title text, snippet text, year smallint, doi text, rank real)
language sql
stable
security invoker
set search_path = ''
as $$
  with q as (select websearch_to_tsquery('simple', app.normalize_search(p_query)) as tsq)
  select * from (
    select 'source'::text, s.id, s.title, left(coalesce(s.abstract, s.note, ''), 600), s.year, s.doi, ts_rank(s.search, q.tsq)
    from public.kb_sources s, q
    where s.organization_id = p_org and s.search @@ q.tsq
    union all
    select 'note'::text, n.id, n.title, left(n.body, 600), null::smallint, null::text, ts_rank(n.search, q.tsq)
    from public.kb_notes n, q
    where n.organization_id = p_org and n.search @@ q.tsq
  ) r
  order by 7 desc
  limit least(greatest(p_limit, 1), 20);
$$;
grant execute on function public.search_knowledge(uuid, text, integer) to authenticated;
