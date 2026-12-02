import { getUserContext } from "@/lib/auth/context";
import { getRoster } from "@/features/athletes/server/queries";
import { csvResponse, toCsv } from "@/lib/csv";

/** CSV export of the active team-season roster: only the minimised pilot fields. */
export async function GET() {
  const ctx = await getUserContext();
  const ts = ctx.activeTeamSeason;
  if (!ts) return new Response("Forbidden", { status: 403 });

  const roster = await getRoster(ts.id);
  const rows = roster.map((r) => ({
    last_name: r.athlete.last_name,
    first_name: r.athlete.first_name,
    date_of_birth: r.athlete.date_of_birth,
    position: r.athlete.position,
    cap_number: r.cap_number ?? r.athlete.default_cap_number,
    status: r.athlete.status,
    roster_role: r.roster_role,
    team: ts.teamName,
    season: ts.seasonName,
  }));
  const csv = toCsv(rows, [
    "last_name",
    "first_name",
    "date_of_birth",
    "position",
    "cap_number",
    "status",
    "roster_role",
    "team",
    "season",
  ]);
  return csvResponse(csv, `roster-${ts.seasonName}.csv`);
}
