-- AI assistant (Phase A): kill switch, owner-only conversations, append-only tool log, knowledge base visibility.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(15);

insert into auth.users (instance_id, id, aud, role, email) values
  ('00000000-0000-0000-0000-000000000000', 'bb400000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'ai.head@example.test'),
  ('00000000-0000-0000-0000-000000000000', 'bb400000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'ai.other@example.test'),
  ('00000000-0000-0000-0000-000000000000', 'bb400000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 'ai.outsider@example.test');
insert into organizations (id, name, short_name, slug) values ('ab400000-0000-4000-8000-000000000001', 'Tai', 'T', 'test-ai');
insert into departments (id, organization_id, name) values ('ab400000-0000-4000-8000-000000000002', 'ab400000-0000-4000-8000-000000000001', 'WP');
insert into organization_members (organization_id, user_id, role) values
  ('ab400000-0000-4000-8000-000000000001', 'bb400000-0000-4000-8000-000000000002', 'member'),
  ('ab400000-0000-4000-8000-000000000001', 'bb400000-0000-4000-8000-000000000003', 'member');
insert into seasons (id, organization_id, name, starts_on, ends_on, status) values
  ('ab400000-0000-4000-8000-000000000003', 'ab400000-0000-4000-8000-000000000001', 's', '2026-09-01', '2027-06-30', 'active');
insert into age_groups (id, organization_id, code, name_el, name_en, gender_scope) values
  ('ab400000-0000-4000-8000-000000000004', 'ab400000-0000-4000-8000-000000000001', 'G', 'Γ', 'G', 'female');
insert into teams (id, organization_id, department_id, name, short_name, gender, age_group_id) values
  ('ab400000-0000-4000-8000-000000000005', 'ab400000-0000-4000-8000-000000000001', 'ab400000-0000-4000-8000-000000000002', 'T1', 'T1', 'female', 'ab400000-0000-4000-8000-000000000004');
insert into team_seasons (id, team_id, season_id, organization_id) values
  ('ab400000-0000-4000-8000-000000000006', 'ab400000-0000-4000-8000-000000000005', 'ab400000-0000-4000-8000-000000000003', 'ab400000-0000-4000-8000-000000000001');
insert into team_staff (team_season_id, user_id, role, starts_on) values
  ('ab400000-0000-4000-8000-000000000006', 'bb400000-0000-4000-8000-000000000002', 'head_coach', '2026-09-01'),
  ('ab400000-0000-4000-8000-000000000006', 'bb400000-0000-4000-8000-000000000003', 'assistant_coach', '2026-09-01');

-- ---- kill switch off: nobody can start a conversation
select set_config('request.jwt.claims', '{"sub":"bb400000-0000-4000-8000-000000000002","role":"authenticated"}', true);
set local role authenticated;
select throws_ok($$ insert into ai_conversations (organization_id, context) values ('ab400000-0000-4000-8000-000000000001', 'research') $$,
  '42501', null, 'no conversations while the assistant is switched off');

reset role;
update platform_settings set value = 'true' where key = 'ai_assistant_enabled';
set local role authenticated;

-- ---- head coach: conversation, messages, tool log
select lives_ok($$ insert into ai_conversations (id, organization_id, context, team_season_id) values
  ('ab400000-0000-4000-8000-000000000010', 'ab400000-0000-4000-8000-000000000001', 'coach', 'ab400000-0000-4000-8000-000000000006') $$,
  'staff start a conversation once the assistant is on');
select lives_ok($$ insert into ai_messages (conversation_id, role, content) values
  ('ab400000-0000-4000-8000-000000000010', 'user', '[{"type":"text","text":"hi"}]') $$, 'the owner appends messages');
select throws_ok($$ insert into ai_messages (conversation_id, role, content) values
  ('ab400000-0000-4000-8000-000000000010', 'tool', '[]') $$, '23514', null, 'unknown roles are rejected');
select lives_ok($$ insert into ai_tool_calls (organization_id, conversation_id, context, tool, allowed) values
  ('ab400000-0000-4000-8000-000000000001', 'ab400000-0000-4000-8000-000000000010', 'coach', 'search_drills', true) $$,
  'tool calls are logged');
update ai_tool_calls set allowed = false;
delete from ai_tool_calls;
select is((select count(*)::int from ai_tool_calls where allowed), 1, 'the tool log cannot be edited or deleted');

-- ---- knowledge base
select lives_ok($$ insert into kb_sources (id, organization_id, title, doi, year, abstract, verified_by, verified_at) values
  ('ab400000-0000-4000-8000-000000000020', 'ab400000-0000-4000-8000-000000000001', 'Sleep and repeated sprint ability in adolescent athletes',
   '10.1234/example.1', 2024, 'Synthetic abstract about ύπνος and sprints', 'manual', now()) $$, 'staff add a verified source');
select throws_ok($$ insert into kb_sources (organization_id, title, doi) values ('ab400000-0000-4000-8000-000000000001', 'x', 'not-a-doi') $$,
  '23514', null, 'malformed DOIs are rejected');
select lives_ok($$ insert into kb_notes (id, organization_id, title, body, visibility) values
  ('ab400000-0000-4000-8000-000000000030', 'ab400000-0000-4000-8000-000000000001', 'Private cue', 'Ύπνος πριν τους αγώνες', 'private') $$,
  'the head coach keeps a private note');
select is((select count(*)::int from search_knowledge('ab400000-0000-4000-8000-000000000001', 'υπνος')), 2,
  'search ignores Greek accents and finds sources and notes');

-- ---- another coach of the same team
select set_config('request.jwt.claims', '{"sub":"bb400000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select is((select count(*)::int from ai_conversations), 0, 'conversations are private to their owner');
select is((select count(*)::int from ai_messages), 0, 'messages are private to the conversation owner');
select is((select count(*)::int from ai_tool_calls), 0, 'other coaches do not see the tool log');
select is((select count(*)::int from search_knowledge('ab400000-0000-4000-8000-000000000001', 'υπνος')), 1,
  'shared sources are visible, private notes are not');

-- ---- outsider (not a member)
select set_config('request.jwt.claims', '{"sub":"bb400000-0000-4000-8000-000000000004","role":"authenticated"}', true);
select is((select count(*)::int from kb_sources), 0, 'non-members see no knowledge base');

select * from finish();
rollback;
