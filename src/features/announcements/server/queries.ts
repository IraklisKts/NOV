import "server-only";
import { createClient } from "@/lib/supabase/server";

/** Announcements visible to the user (RLS decides), pinned first, newest first. */
export async function getAnnouncements(organizationId: string, limit = 50) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("announcements")
    .select(
      "id, title, body, pinned, published_at, expires_at, author_id, author:profiles(full_name), targets:announcement_targets(team_season:team_seasons(id, team:teams(name), season:seasons(name)))",
    )
    .eq("organization_id", organizationId)
    .order("pinned", { ascending: false })
    .order("published_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data ?? [];
}
