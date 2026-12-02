import "server-only";
import { createClient } from "@/lib/supabase/server";
import { normalizeSearch } from "@/lib/utils";

export async function getDrillCategories(organizationId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("drill_categories")
    .select("id, code, name_el, name_en")
    .eq("organization_id", organizationId)
    .order("sort_order");
  return data ?? [];
}

export async function getDrills(
  organizationId: string,
  userId: string,
  filters: { q?: string; category?: string; favorites?: boolean },
) {
  const supabase = await createClient();
  let query = supabase
    .from("drills")
    .select(
      "id, name, objective, difficulty, duration_minutes, visibility, owner_id, links:drill_category_links(category_id), favorites:drill_favorites(user_id)",
    )
    .eq("organization_id", organizationId)
    .is("archived_at", null)
    .order("name")
    .limit(200);
  const q = filters.q
    ? normalizeSearch(filters.q)
        .replace(/[%_,()]/g, " ")
        .trim()
    : "";
  if (q) query = query.ilike("search_text", `%${q}%`);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? [])
    .map((d) => ({
      ...d,
      categoryIds: (d.links ?? []).map((l) => l.category_id),
      isFavorite: (d.favorites ?? []).some((f) => f.user_id === userId),
    }))
    .filter((d) => !filters.category || d.categoryIds.includes(filters.category))
    .filter((d) => !filters.favorites || d.isFavorite);
}

export async function getDrill(id: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("drills")
    .select(
      "id, organization_id, name, description, objective, difficulty, duration_minutes, min_athletes, max_athletes, equipment, instructions, video_urls, coaching_notes, visibility, owner_id, archived_at, owner:profiles!drills_owner_id_fkey(full_name), links:drill_category_links(category_id)",
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data;
}
