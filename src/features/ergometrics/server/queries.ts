import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Better, Target, Unit } from "../domain/values";

export type ErgoTest = {
  id: string;
  code: string;
  name_el: string;
  name_en: string;
  category: string;
  unit: Unit;
  better: Better;
  decimals: number;
  protocol: string | null;
  sort_order: number;
  archived_at: string | null;
};

const TEST_COLS = "id, code, name_el, name_en, category, unit, better, decimals, protocol, sort_order, archived_at";

export async function getErgoTests(organizationId: string, includeArchived = false): Promise<ErgoTest[]> {
  const supabase = await createClient();
  let q = supabase
    .from("ergo_tests")
    .select(TEST_COLS)
    .eq("organization_id", organizationId)
    .order("sort_order")
    .order("name_el");
  if (!includeArchived) q = q.is("archived_at", null);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as ErgoTest[];
}

export async function getErgoSessions(teamSeasonId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ergo_sessions")
    .select("id, test_date, title, tests:ergo_session_tests(test_id), results:ergo_results(count)")
    .eq("team_season_id", teamSeasonId)
    .order("test_date", { ascending: false })
    .limit(200);
  if (error) throw error;
  return (data ?? []).map((s) => ({
    id: s.id,
    test_date: s.test_date,
    title: s.title,
    testCount: s.tests?.length ?? 0,
    resultCount: (s.results as unknown as { count: number }[] | null)?.[0]?.count ?? 0,
  }));
}

export async function getErgoSession(id: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ergo_sessions")
    .select(`id, team_season_id, test_date, title, notes, tests:ergo_session_tests(position, test:ergo_tests(${TEST_COLS}))`)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const tests = [...(data.tests ?? [])]
    .sort((a, b) => a.position - b.position)
    .map((t) => t.test as unknown as ErgoTest)
    .filter(Boolean);
  return { ...data, tests };
}

/** Athletes on the team on a given date (cap order). */
export async function getRosterOn(teamSeasonId: string, date: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("athlete_team_assignments")
    .select("cap_number, athlete:athletes(id, first_name, last_name, position, default_cap_number)")
    .eq("team_season_id", teamSeasonId)
    .lte("starts_on", date)
    .or(`ends_on.is.null,ends_on.gte.${date}`);
  if (error) throw error;
  const seen = new Set<string>();
  const rows: { id: string; name: string; position: string; cap: number | null }[] = [];
  for (const r of data ?? []) {
    if (!r.athlete || seen.has(r.athlete.id)) continue;
    seen.add(r.athlete.id);
    rows.push({
      id: r.athlete.id,
      name: `${r.athlete.last_name} ${r.athlete.first_name}`,
      position: r.athlete.position,
      cap: r.cap_number ?? r.athlete.default_cap_number,
    });
  }
  return rows.sort((a, b) => (a.cap ?? 99) - (b.cap ?? 99) || a.name.localeCompare(b.name, "el"));
}

export type ErgoResultRow = {
  session_id: string;
  test_id: string;
  athlete_id: string;
  value: number;
  test_date: string;
};

/** Every result of a team season (RLS-scoped), oldest first. */
export async function getSeasonResults(teamSeasonId: string): Promise<ErgoResultRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ergo_results")
    .select("session_id, test_id, athlete_id, value, session:ergo_sessions(test_date)")
    .eq("team_season_id", teamSeasonId)
    .limit(20000);
  if (error) throw error;
  return (data ?? [])
    .filter((r) => r.session)
    .map((r) => ({
      session_id: r.session_id,
      test_id: r.test_id,
      athlete_id: r.athlete_id,
      value: Number(r.value),
      test_date: r.session!.test_date,
    }))
    .sort((a, b) => a.test_date.localeCompare(b.test_date));
}

/** One athlete's results across every season the user can see. */
export async function getAthleteResults(athleteId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ergo_results")
    .select(`value, session:ergo_sessions(id, test_date), test:ergo_tests(${TEST_COLS})`)
    .eq("athlete_id", athleteId)
    .limit(5000);
  if (error) throw error;
  return (data ?? [])
    .filter((r) => r.session && r.test)
    .map((r) => ({
      value: Number(r.value),
      test: r.test as unknown as ErgoTest,
      session_id: r.session!.id,
      test_date: r.session!.test_date,
    }))
    .sort((a, b) => a.test_date.localeCompare(b.test_date));
}

/**
 * Last value and best value per athlete:test BEFORE a date (any season the
 * user can see) — drives the "previous", delta and personal-best hints.
 */
export async function getPriorResults(athleteIds: string[], tests: { id: string; better: Better }[], beforeDate: string) {
  const previous: Record<string, number> = {};
  const priorBest: Record<string, number> = {};
  if (!athleteIds.length || !tests.length) return { previous, priorBest };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ergo_results")
    .select("athlete_id, test_id, value, session:ergo_sessions!inner(test_date)")
    .in("athlete_id", athleteIds)
    .in(
      "test_id",
      tests.map((t) => t.id),
    )
    .lt("session.test_date", beforeDate)
    .limit(20000);
  if (error) throw error;
  const better = new Map(tests.map((t) => [t.id, t.better]));
  const rows = (data ?? []).filter((r) => r.session).sort((a, b) => a.session!.test_date.localeCompare(b.session!.test_date));
  for (const r of rows) {
    const k = `${r.athlete_id}:${r.test_id}`;
    const v = Number(r.value);
    previous[k] = v;
    const b = priorBest[k];
    priorBest[k] = b == null ? v : better.get(r.test_id) === "lower" ? Math.min(b, v) : Math.max(b, v);
  }
  return { previous, priorBest };
}

/** Age group of a team season (targets are set per age group). */
export async function getTeamAgeGroup(teamSeasonId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("team_seasons")
    .select("team:teams(age_group:age_groups(id, name_el, name_en))")
    .eq("id", teamSeasonId)
    .maybeSingle();
  return data?.team?.age_group ?? null;
}

/** Targets of one age group, keyed by test id. */
export async function getTargets(ageGroupId: string | null | undefined): Promise<Record<string, Target>> {
  if (!ageGroupId) return {};
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ergo_targets")
    .select("test_id, target_value, basic_value")
    .eq("age_group_id", ageGroupId);
  if (error) throw error;
  return Object.fromEntries(
    (data ?? []).map((r) => [
      r.test_id,
      { target: Number(r.target_value), basic: r.basic_value == null ? null : Number(r.basic_value) },
    ]),
  );
}
