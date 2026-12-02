import "server-only";
import { createClient } from "@/lib/supabase/server";

const MATCH_LIST_SELECT =
  "id, starts_at, status, is_home, round_label, own_score, opponent_score, opponent:opponents(club_name, short_name), competition:competitions(name), plans:match_plans(status)";

export async function getMatches(teamSeasonId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("matches")
    .select(MATCH_LIST_SELECT)
    .eq("team_season_id", teamSeasonId)
    .order("starts_at");
  if (error) throw error;
  return data ?? [];
}

export async function getMatch(id: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("matches")
    .select(
      "id, team_season_id, organization_id, opponent_id, competition_id, round_label, starts_at, venue_id, venue_text, is_home, status, stats_status, own_score, opponent_score, notes, opponent:opponents(club_name, team_name, short_name, city, notes), venue:venues(name), competition:competitions(id, name, level, roster_min, roster_max, field_players, periods, period_seconds, overtime_rule, cap_number_min, cap_number_max, goalkeeper_caps, birth_year_from, birth_year_to, rules_notes)",
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function getMatchPlan(matchId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("match_plans")
    .select(
      "id, status, pre_match_notes, opponent_notes, finalized_at, updated_at, players:match_plan_players(athlete_id, cap_number, is_starter, is_goalkeeper)",
    )
    .eq("match_id", matchId)
    .eq("version_no", 1)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function getOpponents(organizationId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("opponents")
    .select("id, club_name, team_name")
    .eq("organization_id", organizationId)
    .is("archived_at", null)
    .order("club_name");
  return data ?? [];
}

export async function getCompetitions(organizationId: string, seasonId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("competitions")
    .select("id, name")
    .eq("organization_id", organizationId)
    .eq("season_id", seasonId)
    .is("archived_at", null)
    .order("name");
  return data ?? [];
}

/** All plan versions of a match (newest last). */
export async function getMatchPlans(matchId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("match_plans")
    .select(
      "id, version_no, name, status, pre_match_notes, opponent_notes, finalized_at, updated_at, players:match_plan_players(athlete_id, cap_number, is_starter, is_goalkeeper)",
    )
    .eq("match_id", matchId)
    .order("version_no");
  if (error) throw error;
  return data ?? [];
}
