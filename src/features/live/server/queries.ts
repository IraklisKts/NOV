import "server-only";
import { createClient } from "@/lib/supabase/server";

export async function getMatchRoster(matchId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("match_roster")
    .select("athlete_id, cap_number, is_starter, is_goalkeeper, athlete:athletes(first_name, last_name)")
    .eq("match_id", matchId)
    .order("cap_number");
  if (error) throw error;
  return data ?? [];
}

export async function getMatchEvents(matchId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("match_events")
    .select(
      "id, match_id, period, clock_seconds, side, type, actor_athlete_id, secondary_athlete_id, goalkeeper_athlete_id, shot_outcome, situation, location_x, location_y, device_id, client_created_at, created_at, voided_at, void_reason",
    )
    .eq("match_id", matchId)
    .order("period")
    .order("clock_seconds", { ascending: false, nullsFirst: false })
    .order("created_at");
  if (error) throw error;
  return data ?? [];
}
