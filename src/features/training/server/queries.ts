import "server-only";
import { createClient } from "@/lib/supabase/server";
import { athensToIso, athensToday, isoToAthens, shiftDate } from "@/lib/dates";
import { athleteLoad, type AttendedSession } from "../domain/athlete-load";
import { suggestDefaults } from "../domain/session-flow";

export async function getSessionsBetween(teamSeasonId: string, fromIso: string, toIso: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("training_sessions")
    .select(
      "id, starts_at, ends_at, status, title, objectives, series_id, intensity, focus, venue:venues(name), attendance:training_attendance(status)",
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
      "id, team_season_id, series_id, venue_id, starts_at, ends_at, status, title, objectives, description, intensity, focus, rating, venue:venues(name)",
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
    supabase.from("training_attendance").select("athlete_id, status, minutes_late, reason, rpe").eq("session_id", sessionId),
  ]);
  if (aErr) throw aErr;
  if (rErr) throw rErr;
  const byAthlete = new Map((records ?? []).map((r) => [r.athlete_id, r]));
  return (assignments ?? [])
    .filter((a) => a.athlete)
    .map((a) => ({
      athleteId: a.athlete!.id,
      name: `${a.athlete!.first_name} ${a.athlete!.last_name}`,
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

/** Suggested times and venue of a new session on `date` (rule: domain/session-flow). */
export async function getSessionDefaults(teamSeasonId: string, date: string) {
  const supabase = await createClient();
  const [{ data: ts }, { data: recent }] = await Promise.all([
    supabase.from("team_seasons").select("default_venue_id").eq("id", teamSeasonId).maybeSingle(),
    supabase
      .from("training_sessions")
      .select("starts_at, ends_at, venue_id")
      .eq("team_season_id", teamSeasonId)
      .neq("status", "cancelled")
      .lt("starts_at", athensToIso(date, "00:00"))
      .order("starts_at", { ascending: false })
      .limit(30),
  ]);
  return suggestDefaults(
    (recent ?? []).map((s) => {
      const start = isoToAthens(s.starts_at);
      return { date: start.date, start: start.time, end: isoToAthens(s.ends_at).time, venue_id: s.venue_id };
    }),
    date,
    ts?.default_venue_id ?? null,
  );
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

/** Non-cancelled sessions of a team season in a range, for the load view. */
export async function getLoadSessions(teamSeasonId: string, fromIso: string, toIso: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("training_sessions")
    .select("id, starts_at, ends_at, status, intensity, focus, rating")
    .eq("team_season_id", teamSeasonId)
    .neq("status", "cancelled")
    .gte("starts_at", fromIso)
    .lt("starts_at", toIso)
    .order("starts_at");
  if (error) throw error;
  return data ?? [];
}

/** Sessions (past, not cancelled) with attendance and the roster of the range, for the attendance report. */
export async function getAttendanceReport(
  teamSeasonId: string,
  fromDate: string,
  toDate: string,
  fromIso: string,
  toIso: string,
) {
  const supabase = await createClient();
  const [sessionsRes, assignmentsRes] = await Promise.all([
    supabase
      .from("training_sessions")
      .select("id, starts_at, attendance:training_attendance(athlete_id, status)")
      .eq("team_season_id", teamSeasonId)
      .neq("status", "cancelled")
      .gte("starts_at", fromIso)
      .lt("starts_at", toIso)
      .lte("starts_at", new Date().toISOString())
      .order("starts_at"),
    supabase
      .from("athlete_team_assignments")
      .select("cap_number, starts_on, ends_on, athlete:athletes(id, first_name, last_name, position)")
      .eq("team_season_id", teamSeasonId)
      .lte("starts_on", toDate)
      .or(`ends_on.is.null,ends_on.gte.${fromDate}`),
  ]);
  if (sessionsRes.error) throw sessionsRes.error;
  if (assignmentsRes.error) throw assignmentsRes.error;
  return { sessions: sessionsRes.data ?? [], assignments: assignmentsRes.data ?? [] };
}

/**
 * Load of every rostered athlete over the last 28 days from attendance (present /
 * late) × session minutes × effort, with overload warnings. Warnings first.
 */
export async function getAthleteLoads(teamSeasonId: string, today: string = athensToday()) {
  const supabase = await createClient();
  const from = shiftDate(today, -27);
  const [sessions, roster] = await Promise.all([
    supabase
      .from("training_sessions")
      .select("starts_at, ends_at, intensity, attendance:training_attendance(athlete_id, status, rpe)")
      .eq("team_season_id", teamSeasonId)
      .neq("status", "cancelled")
      .gte("starts_at", athensToIso(from, "00:00"))
      .lt("starts_at", athensToIso(shiftDate(today, 1), "00:00")),
    supabase
      .from("athlete_team_assignments")
      .select("athlete:athletes(id, first_name, last_name)")
      .eq("team_season_id", teamSeasonId)
      .is("ends_on", null),
  ]);
  if (sessions.error) throw sessions.error;
  if (roster.error) throw roster.error;
  const byAthlete = new Map<string, AttendedSession[]>();
  for (const s of sessions.data ?? []) {
    const minutes = Math.round((new Date(s.ends_at).getTime() - new Date(s.starts_at).getTime()) / 60000);
    const date = isoToAthens(s.starts_at).date;
    for (const a of s.attendance ?? []) {
      if (a.status !== "present" && a.status !== "late") continue;
      const list = byAthlete.get(a.athlete_id) ?? [];
      list.push({ date, minutes, intensity: s.intensity, rpe: a.rpe });
      byAthlete.set(a.athlete_id, list);
    }
  }
  const rank = { danger: 0, warning: 1 } as const;
  return (roster.data ?? [])
    .flatMap((r) => (r.athlete ? [r.athlete] : []))
    .map((a) => ({
      id: a.id,
      name: `${a.first_name} ${a.last_name}`,
      ...athleteLoad(byAthlete.get(a.id) ?? [], today),
    }))
    .sort(
      (x, y) =>
        (x.level ? rank[x.level] : 2) - (y.level ? rank[y.level] : 2) || y.acute - x.acute || x.name.localeCompare(y.name, "el"),
    );
}
export type AthleteLoadRow = Awaited<ReturnType<typeof getAthleteLoads>>[number];
