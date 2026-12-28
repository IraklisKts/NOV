import "server-only";
import { createClient } from "@/lib/supabase/server";
import { athensToIso, athensToday, athensWeek, isoToAthens, shiftDate } from "@/lib/dates";
import { getAthleteLoads, getAttendanceReport } from "@/features/training/server/queries";
import { ABSENT_ALERT, summarise, type Mark } from "@/features/training/domain/attendance-report";
import type { AttendanceStatus } from "@/features/training/domain/attendance";
import { LOAD_SPIKE, weeklyLoad } from "@/features/training/domain/load";
import { buildAlerts, type Alert } from "../domain/alerts";

/** Days ahead checked for unplanned sessions and unfinalised match plans. */
export const ALERT_AHEAD_DAYS = 7;
/** Days back checked for testing days without results. */
const ERGO_BACK_DAYS = 30;
/** Days back checked for sessions that were never closed. */
const OPEN_SESSION_BACK_DAYS = 14;
/** Days back checked for matches without a result, and how long after the start one is expected. */
const RESULT_BACK_DAYS = 30;
const RESULT_AFTER_HOURS = 3;
/** Window of sessions used for the absence runs. */
const ATTENDANCE_BACK_DAYS = 56;

/** Coach to-do alerts for one team-season, read with the user's session (RLS applies). */
export async function getDashboardAlerts(teamSeasonId: string): Promise<Alert[]> {
  const supabase = await createClient();
  const today = athensToday();
  const nowIso = new Date().toISOString();
  const aheadIso = new Date(Date.now() + ALERT_AHEAD_DAYS * 86400_000).toISOString();
  const thisMonday = athensWeek(today).days[0];
  const lastMonday = shiftDate(thisMonday, -7);
  const from = shiftDate(today, -ATTENDANCE_BACK_DAYS);

  const [report, loadRes, ergoRes, matchRes, sessionRes, athleteLoads, openRes, resultRes] = await Promise.all([
    getAttendanceReport(teamSeasonId, from, today, athensToIso(from, "00:00"), athensToIso(shiftDate(today, 1), "00:00")),
    supabase
      .from("training_sessions")
      .select("starts_at, ends_at, intensity, focus")
      .eq("team_season_id", teamSeasonId)
      .neq("status", "cancelled")
      .gte("starts_at", athensWeek(lastMonday).start)
      .lt("starts_at", athensWeek(thisMonday).end),
    supabase
      .from("ergo_sessions")
      .select("id, test_date, title, tests:ergo_session_tests(test_id), results:ergo_results(count)")
      .eq("team_season_id", teamSeasonId)
      .lt("test_date", today)
      .gte("test_date", shiftDate(today, -ERGO_BACK_DAYS)),
    supabase
      .from("matches")
      .select("id, starts_at, opponent:opponents(club_name, short_name), plans:match_plans(status)")
      .eq("team_season_id", teamSeasonId)
      .eq("status", "scheduled")
      .gte("starts_at", nowIso)
      .lt("starts_at", aheadIso)
      .order("starts_at"),
    supabase
      .from("training_sessions")
      .select("id, starts_at, objectives, blocks:session_blocks(count)")
      .eq("team_season_id", teamSeasonId)
      .eq("status", "scheduled")
      .gte("starts_at", nowIso)
      .lt("starts_at", aheadIso)
      .order("starts_at"),
    getAthleteLoads(teamSeasonId, today),
    supabase
      .from("training_sessions")
      .select("id, starts_at, intensity, attendance:training_attendance(count)")
      .eq("team_season_id", teamSeasonId)
      .eq("status", "scheduled")
      .lt("ends_at", nowIso)
      .gte("starts_at", new Date(Date.now() - OPEN_SESSION_BACK_DAYS * 86400_000).toISOString()),
    supabase
      .from("matches")
      .select("id, starts_at, opponent:opponents(club_name, short_name)")
      .eq("team_season_id", teamSeasonId)
      .eq("status", "scheduled")
      .lt("starts_at", new Date(Date.now() - RESULT_AFTER_HOURS * 3600_000).toISOString())
      .gte("starts_at", new Date(Date.now() - RESULT_BACK_DAYS * 86400_000).toISOString())
      .order("starts_at", { ascending: false }),
  ]);
  for (const r of [loadRes, ergoRes, matchRes, sessionRes, openRes, resultRes]) if (r.error) throw r.error;

  // Absence runs (same rule as the attendance report)
  const sessions = report.sessions.map((s) => ({ id: s.id, date: isoToAthens(s.starts_at).date, att: s.attendance ?? [] }));
  const seen = new Set<string>();
  const absentRuns = report.assignments.flatMap((a) => {
    if (!a.athlete || seen.has(a.athlete.id) || (a.ends_on && a.ends_on < today)) return [];
    const athlete = a.athlete;
    seen.add(athlete.id);
    const marks: Mark[] = sessions
      .filter((s) => s.date >= a.starts_on)
      .map((s) => ({
        sessionId: s.id,
        date: s.date,
        status: (s.att.find((r) => r.athlete_id === athlete.id)?.status ?? null) as AttendanceStatus | null,
      }));
    return [{ id: athlete.id, name: `${athlete.first_name} ${athlete.last_name}`, run: summarise(marks).absentRun }];
  });

  const weekOf = (iso: string) => athensWeek(isoToAthens(iso).date).days[0];
  const [, thisWeek] = weeklyLoad(
    (loadRes.data ?? []).map((s) => ({
      week: weekOf(s.starts_at),
      minutes: Math.round((new Date(s.ends_at).getTime() - new Date(s.starts_at).getTime()) / 60000),
      intensity: s.intensity,
      focus: s.focus ?? [],
    })),
    [lastMonday, thisMonday],
  );

  const count = (x: unknown) => (x as { count: number }[] | null)?.[0]?.count ?? 0;
  return buildAlerts({
    absentRuns,
    absentThreshold: ABSENT_ALERT,
    overloads: athleteLoads.flatMap((a) => (a.level ? [{ ...a, level: a.level }] : [])),
    loadChange: thisWeek.change,
    loadThreshold: LOAD_SPIKE,
    ergoSessions: (ergoRes.data ?? []).map((s) => ({
      id: s.id,
      test_date: s.test_date,
      title: s.title,
      testCount: s.tests?.length ?? 0,
      resultCount: count(s.results),
    })),
    matches: (matchRes.data ?? []).map((m) => ({
      id: m.id,
      starts_at: m.starts_at,
      opponent: m.opponent?.short_name ?? m.opponent?.club_name ?? "",
      planStatuses: (m.plans ?? []).map((p) => p.status),
    })),
    sessions: (sessionRes.data ?? []).map((s) => ({
      id: s.id,
      starts_at: s.starts_at,
      objectives: s.objectives,
      blockCount: count(s.blocks),
    })),
    openSessions: (openRes.data ?? []).map((s) => ({
      id: s.id,
      starts_at: s.starts_at,
      date: isoToAthens(s.starts_at).date,
      intensity: s.intensity,
      recorded: count(s.attendance),
    })),
    pastMatches: (resultRes.data ?? []).map((m) => ({
      id: m.id,
      starts_at: m.starts_at,
      opponent: m.opponent?.short_name ?? m.opponent?.club_name ?? "",
    })),
  });
}
