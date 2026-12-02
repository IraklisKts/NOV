import "server-only";
import { createClient } from "@/lib/supabase/server";

export type RosterEntry = Awaited<ReturnType<typeof getRoster>>[number];

/** Current roster (open assignments) of a team season. RLS restricts visibility. */
export async function getRoster(teamSeasonId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("athlete_team_assignments")
    .select(
      "id, roster_role, cap_number, starts_on, athlete:athletes(id, first_name, last_name, date_of_birth, position, default_cap_number, status, archived_at)",
    )
    .eq("team_season_id", teamSeasonId)
    .is("ends_on", null);
  if (error) throw error;
  return (data ?? [])
    .filter((r) => r.athlete)
    .map((r) => ({ ...r, athlete: r.athlete! }))
    .sort(
      (a, b) =>
        (a.cap_number ?? a.athlete.default_cap_number ?? 99) - (b.cap_number ?? b.athlete.default_cap_number ?? 99) ||
        a.athlete.last_name.localeCompare(b.athlete.last_name, "el"),
    );
}

export async function getAthlete(id: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("athletes")
    .select(
      "id, organization_id, first_name, last_name, date_of_birth, position, default_cap_number, status, archived_at, created_at",
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/** All team-season assignments the user can see for one athlete (season history). */
export async function getAthleteHistory(athleteId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("athlete_team_assignments")
    .select(
      "id, roster_role, cap_number, starts_on, ends_on, team_season:team_seasons(id, team:teams(name), season:seasons(name, starts_on))",
    )
    .eq("athlete_id", athleteId)
    .order("starts_on", { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export type AttendanceSummary = { present: number; late: number; absent: number; excused: number; total: number };

export async function getAthleteAttendanceSummary(athleteId: string, teamSeasonId?: string): Promise<AttendanceSummary> {
  const supabase = await createClient();
  let q = supabase.from("training_attendance").select("status").eq("athlete_id", athleteId);
  if (teamSeasonId) q = q.eq("team_season_id", teamSeasonId);
  const { data, error } = await q;
  if (error) throw error;
  const s: AttendanceSummary = { present: 0, late: 0, absent: 0, excused: 0, total: 0 };
  for (const r of data ?? []) {
    s[r.status] += 1;
    s.total += 1;
  }
  return s;
}

/** Athletes of the organisation that are not on this team season's current roster (admins/coaches see what RLS allows). */
export async function getAthletesNotOnRoster(teamSeasonId: string, organizationId: string) {
  const supabase = await createClient();
  const [{ data: all }, roster] = await Promise.all([
    supabase
      .from("athletes")
      .select("id, first_name, last_name, date_of_birth, position")
      .eq("organization_id", organizationId)
      .is("archived_at", null)
      .order("last_name"),
    getRoster(teamSeasonId),
  ]);
  const onRoster = new Set(roster.map((r) => r.athlete.id));
  return (all ?? []).filter((a) => !onRoster.has(a.id));
}
