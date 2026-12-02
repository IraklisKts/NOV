import "server-only";
import { createClient } from "@/lib/supabase/server";
import { isoToAthens } from "@/lib/dates";

export async function getSessionsBetween(teamSeasonId: string, fromIso: string, toIso: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("training_sessions")
    .select(
      "id, starts_at, ends_at, status, title, objectives, series_id, venue:venues(name), attendance:training_attendance(status)",
    )
    .eq("team_season_id", teamSeasonId)
    .gte("starts_at", fromIso)
    .lt("starts_at", toIso)
    .order("starts_at");
  if (error) throw error;
  return data ?? [];
}

export async function getSession(id: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("training_sessions")
    .select(
      "id, team_season_id, series_id, venue_id, starts_at, ends_at, status, title, objectives, description, intensity, venue:venues(name)",
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/**
 * Roster for a session date plus any recorded attendance. Athletes whose
 * assignment did not cover the session date are excluded.
 */
export async function getSessionAttendance(sessionId: string, teamSeasonId: string, startsAt: string) {
  const supabase = await createClient();
  const date = isoToAthens(startsAt).date;
  const [{ data: assignments, error: aErr }, { data: records, error: rErr }] = await Promise.all([
    supabase
      .from("athlete_team_assignments")
      .select("cap_number, athlete:athletes(id, first_name, last_name, position, status)")
      .eq("team_season_id", teamSeasonId)
      .lte("starts_on", date)
      .or(`ends_on.is.null,ends_on.gte.${date}`),
    supabase.from("training_attendance").select("athlete_id, status, minutes_late, reason").eq("session_id", sessionId),
  ]);
  if (aErr) throw aErr;
  if (rErr) throw rErr;
  const byAthlete = new Map((records ?? []).map((r) => [r.athlete_id, r]));
  return (assignments ?? [])
    .filter((a) => a.athlete)
    .map((a) => ({
      athleteId: a.athlete!.id,
      name: `${a.athlete!.last_name} ${a.athlete!.first_name}`,
      position: a.athlete!.position,
      athleteStatus: a.athlete!.status,
      cap: a.cap_number,
      record: byAthlete.get(a.athlete!.id) ?? null,
    }))
    .sort((x, y) => (x.cap ?? 99) - (y.cap ?? 99) || x.name.localeCompare(y.name, "el"));
}

export async function getSessionNotes(sessionId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("session_notes")
    .select("id, body, created_at, author_id, author:profiles(full_name)")
    .eq("session_id", sessionId)
    .order("created_at");
  if (error) throw error;
  return data ?? [];
}

export async function getVenues(organizationId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("venues")
    .select("id, name")
    .eq("organization_id", organizationId)
    .is("archived_at", null)
    .order("name");
  return data ?? [];
}

/** Attendance records of a team season within a date range (for CSV export and dashboard). */
export async function getAttendanceRecords(teamSeasonId: string, fromIso?: string, toIso?: string) {
  const supabase = await createClient();
  let q = supabase
    .from("training_attendance")
    .select("status, minutes_late, session:training_sessions!inner(starts_at, status), athlete:athletes(first_name, last_name)")
    .eq("team_season_id", teamSeasonId);
  if (fromIso) q = q.gte("session.starts_at", fromIso);
  if (toIso) q = q.lt("session.starts_at", toIso);
  const { data, error } = await q;
  if (error) throw error;
  return data ?? [];
}
