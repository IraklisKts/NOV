import { getUserContext } from "@/lib/auth/context";
import { csvResponse, toCsv } from "@/lib/csv";
import { createClient } from "@/lib/supabase/server";

/** Ergometric results CSV for the active team season (RLS-scoped). */
export async function GET() {
  const ctx = await getUserContext();
  const ts = ctx.activeTeamSeason;
  if (!ts) return new Response("Forbidden", { status: 403 });

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ergo_results")
    .select(
      "value, session:ergo_sessions(test_date, title), test:ergo_tests(code, name_el, unit), athlete:athletes(first_name, last_name)",
    )
    .eq("team_season_id", ts.id)
    .limit(20000);
  if (error) return new Response("Error", { status: 500 });

  const rows = (data ?? [])
    .filter((r) => r.session && r.test && r.athlete)
    .map((r) => ({
      date: r.session!.test_date,
      session: r.session!.title ?? "",
      test_code: r.test!.code,
      test: r.test!.name_el,
      unit: r.test!.unit,
      last_name: r.athlete!.last_name,
      first_name: r.athlete!.first_name,
      value: Number(r.value),
    }))
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) || a.test.localeCompare(b.test, "el") || a.last_name.localeCompare(b.last_name, "el"),
    );

  const csv = toCsv(rows, ["date", "session", "test_code", "test", "unit", "last_name", "first_name", "value"]);
  return csvResponse(csv, `ergometrics-${ts.seasonName}.csv`);
}
