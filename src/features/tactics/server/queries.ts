import "server-only";
import { createClient } from "@/lib/supabase/server";

export async function getFolders(organizationId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("tactic_folders").select("id, name").eq("organization_id", organizationId).order("name");
  return data ?? [];
}

export async function getTactics(organizationId: string, folderId?: string) {
  const supabase = await createClient();
  let q = supabase
    .from("tactics")
    .select(
      "id, name, situation, visibility, folder_id, updated_at, pool_length_m, frames:tactic_frames(position, duration_ms, data)",
    )
    .eq("organization_id", organizationId)
    .is("archived_at", null)
    .order("updated_at", { ascending: false })
    .limit(200);
  if (folderId) q = q.eq("folder_id", folderId);
  const { data, error } = await q;
  if (error) throw error;
  return data ?? [];
}

export async function getTactic(id: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tactics")
    .select(
      "id, organization_id, folder_id, name, description, situation, pool_length_m, pool_width_m, visibility, owner_id, archived_at, frames:tactic_frames(position, duration_ms, caption, data)",
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (data) data.frames = [...(data.frames ?? [])].sort((a, b) => a.position - b.position);
  return data;
}
