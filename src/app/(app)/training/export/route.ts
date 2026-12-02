import { getUserContext } from "@/lib/auth/context";
import { getAttendanceRecords } from "@/features/training/server/queries";
import { csvResponse, toCsv } from "@/lib/csv";
import { isoToAthens } from "@/lib/dates";

/** Attendance CSV for the active team season (whole season, RLS-scoped). */
export async function GET() {
  const ctx = await getUserContext();
  const ts = ctx.activeTeamSeason;
  if (!ts) return new Response("Forbidden", { status: 403 });

  const records = await getAttendanceRecords(ts.id);
  const rows = records
    .filter((r) => r.session && r.athlete)
    .map((r) => {
      const local = isoToAthens(r.session!.starts_at);
      return {
        date: local.date,
        time: local.time,
        last_name: r.athlete!.last_name,
        first_name: r.athlete!.first_name,
        status: r.status,
        minutes_late: r.minutes_late,
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time) || a.last_name.localeCompare(b.last_name, "el"));

  const csv = toCsv(rows, ["date", "time", "last_name", "first_name", "status", "minutes_late"]);
  return csvResponse(csv, `attendance-${ts.seasonName}.csv`);
}
