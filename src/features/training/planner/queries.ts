import "server-only";
import { createClient } from "@/lib/supabase/server";

export async function getSessionBlocks(sessionId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("session_blocks")
    .select("title, minutes, drill_id, notes")
    .eq("session_id", sessionId)
    .order("position");
  if (error) throw error;
  return data ?? [];
}

export async function getTemplates(organizationId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("training_plans")
    .select("id, name, description, visibility, owner_id, blocks:plan_blocks(minutes)")
    .eq("organization_id", organizationId)
    .order("name");
  if (error) throw error;
  return data ?? [];
}

export async function getTemplate(id: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("training_plans")
    .select(
      "id, organization_id, name, description, visibility, owner_id, blocks:plan_blocks(title, minutes, drill_id, notes, position)",
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (data) data.blocks = [...(data.blocks ?? [])].sort((a, b) => a.position - b.position);
  return data;
}

/** Drill options for the block editor (visible drills only, via RLS). */
export async function getDrillOptions(organizationId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("drills")
    .select("id, name, duration_minutes")
    .eq("organization_id", organizationId)
    .is("archived_at", null)
    .order("name")
    .limit(500);
  return data ?? [];
}
