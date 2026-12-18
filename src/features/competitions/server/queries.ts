import "server-only";
import { createClient } from "@/lib/supabase/server";
import { athensToday, athensToIso } from "@/lib/dates";
import { addDays } from "@/features/periodization/domain/dates";
import type { Phase } from "../domain/phases";

/**
 * Competition phases of a team season: the season targets of the team's age group
 * (from whichever team season holds that planning track) plus the team season's own
 * targets without a track; each with the number of this team's matches already
 * entered in its dates. Read with the user's session (RLS).
 */
export async function getCompetitionPhases(teamSeasonId: string, from: string = addDays(athensToday(), -30)): Promise<Phase[]> {
  const supabase = await createClient();
  const { data: ts } = await supabase
    .from("team_seasons")
    .select("organization_id, team:teams(age_group_id)")
    .eq("id", teamSeasonId)
    .maybeSingle();
  if (!ts) return [];
  const ageGroupId = ts.team?.age_group_id;
  let q = supabase
    .from("season_targets")
    .select("id, title, priority, starts_on, ends_on")
    .eq("organization_id", ts.organization_id)
    .gte("ends_on", from)
    .order("starts_on");
  q = ageGroupId
    ? q.or(`age_group_id.eq.${ageGroupId},and(team_season_id.eq.${teamSeasonId},age_group_id.is.null)`)
    : q.eq("team_season_id", teamSeasonId).is("age_group_id", null);
  const { data: targets, error } = await q;
  if (error) throw error;
  if (!targets?.length) return [];

  const first = targets[0]!.starts_on;
  const last = targets.reduce((m, x) => (x.ends_on > m ? x.ends_on : m), first);
  const { data: matches, error: mErr } = await supabase
    .from("matches")
    .select("starts_at")
    .eq("team_season_id", teamSeasonId)
    .neq("status", "cancelled")
    .gte("starts_at", athensToIso(first, "00:00"))
    .lt("starts_at", athensToIso(addDays(last, 1), "00:00"));
  if (mErr) throw mErr;
  return targets.map((x) => ({
    id: x.id,
    title: x.title,
    priority: x.priority,
    startsOn: x.starts_on,
    endsOn: x.ends_on,
    matchCount: (matches ?? []).filter((m) => {
      const t = new Date(m.starts_at).getTime();
      return (
        t >= new Date(athensToIso(x.starts_on, "00:00")).getTime() &&
        t < new Date(athensToIso(addDays(x.ends_on, 1), "00:00")).getTime()
      );
    }).length,
  }));
}
