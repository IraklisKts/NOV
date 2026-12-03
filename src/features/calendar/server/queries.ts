import "server-only";
import { createClient } from "@/lib/supabase/server";

/** The caller's feed link metadata (never the token, which is only stored hashed). */
export async function getCalendarFeed() {
  const supabase = await createClient();
  const { data, error } = await supabase.from("calendar_feeds").select("created_at, last_used_at").maybeSingle();
  if (error) throw error;
  return data;
}
