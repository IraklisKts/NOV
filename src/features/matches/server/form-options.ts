import "server-only";
import type { TeamSeasonAccess } from "@/lib/auth/context";
import { createClient } from "@/lib/supabase/server";
import { getVenues } from "@/features/training/server/queries";
import { getCompetitions, getOpponents } from "./queries";

export async function getMatchFormOptions(ts: TeamSeasonAccess) {
  const supabase = await createClient();
  const [opponents, competitions, venues, team] = await Promise.all([
    getOpponents(ts.organizationId),
    getCompetitions(ts.organizationId, ts.seasonId),
    getVenues(ts.organizationId),
    supabase.from("team_seasons").select("default_venue_id").eq("id", ts.id).maybeSingle(),
  ]);
  return {
    opponents: opponents.map((o) => ({ id: o.id, label: o.team_name ? `${o.club_name} — ${o.team_name}` : o.club_name })),
    competitions: competitions.map((c) => ({ id: c.id, label: c.name })),
    venues: venues.map((v) => ({ id: v.id, label: v.name })),
    homeVenueId: team.data?.default_venue_id ?? null,
  };
}
