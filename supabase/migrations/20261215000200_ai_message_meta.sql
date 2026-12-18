-- Display metadata kept with an assistant message (resolved citations, tool activity),
-- so a conversation can be shown again without re-running the citation gate.
alter table public.ai_messages
  add column meta jsonb check (meta is null or jsonb_typeof(meta) = 'object');
