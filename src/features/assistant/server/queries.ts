import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { MessageParam } from "../domain/stored";

/** Is the assistant switched on (platform kill switch, docs/ai/AI_ARCHITECTURE.md §6)? */
export async function isAssistantEnabled(): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase.from("platform_settings").select("value").eq("key", "ai_assistant_enabled").maybeSingle();
  return data?.value === true;
}

/** The user's own conversations, newest first. */
export async function listConversations(limit = 30) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ai_conversations")
    .select("id, title, context, updated_at")
    .order("updated_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data ?? [];
}

/** One conversation (RLS: owner only) with its stored messages. */
export async function getConversation(id: string) {
  const supabase = await createClient();
  const [conv, msgs] = await Promise.all([
    supabase.from("ai_conversations").select("id, title, context, team_season_id, organization_id").eq("id", id).maybeSingle(),
    supabase.from("ai_messages").select("id, role, content, meta").eq("conversation_id", id).order("id"),
  ]);
  if (conv.error) throw conv.error;
  if (msgs.error) throw msgs.error;
  if (!conv.data) return null;
  return {
    ...conv.data,
    messages: (msgs.data ?? []) as { id: number; role: MessageParam["role"]; content: unknown[]; meta: unknown }[],
  };
}

/** Tokens used by the user this calendar month (input + output + cache writes, cache reads at 10 %). */
export async function monthlyTokens(): Promise<number> {
  const supabase = await createClient();
  const start = new Date();
  start.setUTCDate(1);
  start.setUTCHours(0, 0, 0, 0);
  const { data, error } = await supabase
    .from("ai_messages")
    .select("usage")
    .eq("role", "assistant")
    .gte("created_at", start.toISOString());
  if (error) throw error;
  return (data ?? []).reduce((sum, r) => {
    const u = (r.usage ?? {}) as Record<string, number | null>;
    return (
      sum +
      (u.input_tokens ?? 0) +
      (u.output_tokens ?? 0) +
      (u.cache_creation_input_tokens ?? 0) +
      0.1 * (u.cache_read_input_tokens ?? 0)
    );
  }, 0);
}

export const monthlyBudget = () => Number(process.env.AI_MONTHLY_TOKEN_BUDGET ?? 3_000_000);

/** Library items for the knowledge page. */
export async function getLibrary(organizationId: string) {
  const supabase = await createClient();
  const [sources, notes] = await Promise.all([
    supabase
      .from("kb_sources")
      .select("id, title, authors, year, journal, volume, issue, pages, doi, url, note, tags, visibility, created_by, created_at")
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("kb_notes")
      .select("id, title, body, tags, visibility, author_id, created_at")
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false })
      .limit(200),
  ]);
  if (sources.error) throw sources.error;
  if (notes.error) throw notes.error;
  return { sources: sources.data ?? [], notes: notes.data ?? [] };
}
