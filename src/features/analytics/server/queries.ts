import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { StatEvent } from "../domain/stats";

export type AnalyticsFilters = { competitionId?: string; from?: string; to?: string };

/**
 * Everything the analytics page needs for VERIFIED matches of a team season
 * (unverified matches never feed statistics).
 */
export async function getVerifiedMatchData(teamSeasonId: string, f: AnalyticsFilters) {
  const supabase = await createClient();
  let q = supabase
    .from("matches")
    .select(
      "id, starts_at, own_score, opponent_score, competition_id, opponent:opponents(short_name, club_name), competition:competitions(name)",
    )
    .eq("team_season_id", teamSeasonId)
    .eq("stats_status", "verified")
    .order("starts_at");
  if (f.competitionId) q = q.eq("competition_id", f.competitionId);
  if (f.from) q = q.gte("starts_at", f.from);
  if (f.to) q = q.lt("starts_at", f.to);
  const { data: matches, error } = await q;
  if (error) throw error;
  const ids = (matches ?? []).map((m) => m.id);
  if (ids.length === 0) return { matches: [], events: [] as StatEvent[], rosters: [], athletes: [] };

  const [{ data: events, error: eErr }, { data: rosters, error: rErr }] = await Promise.all([
    supabase
      .from("match_events")
      .select(
        "match_id, period, side, type, actor_athlete_id, secondary_athlete_id, goalkeeper_athlete_id, shot_outcome, situation, location_x, location_y, voided_at",
      )
      .in("match_id", ids)
      .is("voided_at", null),
    supabase
      .from("match_roster")
      .select("match_id, athlete_id, is_goalkeeper, athlete:athletes(first_name, last_name, default_cap_number)")
      .in("match_id", ids),
  ]);
  if (eErr) throw eErr;
  if (rErr) throw rErr;

  const athletes = new Map<string, { id: string; name: string; cap: number | null }>();
  for (const r of rosters ?? []) {
    if (r.athlete && !athletes.has(r.athlete_id)) {
      athletes.set(r.athlete_id, {
        id: r.athlete_id,
        name: `${r.athlete.first_name} ${r.athlete.last_name}`,
        cap: r.athlete.default_cap_number,
      });
    }
  }
  return {
    matches: matches ?? [],
    events: (events ?? []).map((e) => ({
      ...e,
      location_x: e.location_x == null ? null : Number(e.location_x),
      location_y: e.location_y == null ? null : Number(e.location_y),
    })) as StatEvent[],
    rosters: (rosters ?? []).map((r) => ({ match_id: r.match_id, athlete_id: r.athlete_id, is_goalkeeper: r.is_goalkeeper })),
    athletes: [...athletes.values()].sort((a, b) => a.name.localeCompare(b.name, "el")),
  };
}
