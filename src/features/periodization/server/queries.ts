import "server-only";
import { isoToAthens } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import { CSS_DISTANCES, computeCss } from "@/features/ergometrics/domain/endurance";
import type { ContentSplit, Phase, Priority, Profile, ZoneSplit } from "../domain/plan";

export type Track = { id: string | null; name: string; profile: Profile };
export type TargetRow = {
  id: string;
  ageGroupId: string | null;
  title: string;
  kind: string;
  priority: Priority;
  startsOn: string;
  endsOn: string;
  notes: string | null;
};
export type WeekRow = {
  id: string;
  ageGroupId: string | null;
  weekStart: string;
  phase: Phase;
  load: number;
  zones: ZoneSplit;
  content: ContentSplit;
  notes: string | null;
  isManual: boolean;
};
export type ZoneRow = {
  code: string;
  name_el: string;
  name_en: string;
  hr_text: string | null;
  lactate_text: string | null;
  content_el: string | null;
  content_en: string | null;
  paceRatioFast: number | null;
  paceRatioSlow: number | null;
};
export type GroupRow = { id: string; kind: "level" | "swim"; name: string; notes: string | null; members: string[] };

/** Everything the periodisation pages need for one team season. */
export async function getPeriodization(teamSeasonId: string) {
  const supabase = await createClient();
  const { data: ts, error: tsErr } = await supabase
    .from("team_seasons")
    .select(
      "id, organization_id, team:teams(name, age_group:age_groups(id, name_el, name_en, training_profile)), season:seasons(starts_on, ends_on)",
    )
    .eq("id", teamSeasonId)
    .maybeSingle();
  if (tsErr) throw tsErr;
  if (!ts?.team || !ts.season) return null;

  const [ageGroups, targets, weeks, zones, groups, members] = await Promise.all([
    supabase
      .from("age_groups")
      .select("id, name_el, name_en, training_profile, gender_scope")
      .eq("organization_id", ts.organization_id)
      .is("archived_at", null)
      .order("sort_order"),
    supabase.from("season_targets").select("*").eq("team_season_id", teamSeasonId).order("starts_on"),
    supabase.from("training_weeks").select("*").eq("team_season_id", teamSeasonId).order("week_start"),
    supabase.from("training_zones").select("*").eq("organization_id", ts.organization_id).order("sort_order"),
    supabase
      .from("training_groups")
      .select("id, kind, name, notes, sort_order")
      .eq("team_season_id", teamSeasonId)
      .order("sort_order")
      .order("name"),
    supabase.from("training_group_members").select("group_id, athlete_id").eq("team_season_id", teamSeasonId),
  ]);
  for (const r of [ageGroups, targets, weeks, zones, groups, members]) if (r.error) throw r.error;

  const own = ts.team.age_group!;
  return {
    teamSeasonId,
    organizationId: ts.organization_id,
    season: { startsOn: ts.season.starts_on, endsOn: ts.season.ends_on },
    ownAgeGroupId: own.id,
    ageGroups: (ageGroups.data ?? []).map((g) => ({
      id: g.id,
      name_el: g.name_el,
      name_en: g.name_en,
      profile: g.training_profile as Profile,
      gender: g.gender_scope,
    })),
    targets: (targets.data ?? []).map((t): TargetRow => ({
      id: t.id,
      ageGroupId: t.age_group_id,
      title: t.title,
      kind: t.kind,
      priority: t.priority as Priority,
      startsOn: t.starts_on,
      endsOn: t.ends_on,
      notes: t.notes,
    })),
    weeks: (weeks.data ?? []).map((w): WeekRow => ({
      id: w.id,
      ageGroupId: w.age_group_id,
      weekStart: w.week_start,
      phase: w.phase as Phase,
      load: w.load,
      zones: [w.z1, w.z2, w.z3, w.z4, w.z5],
      content: { swimLong: w.swim_long, swimShort: w.swim_short, technique: w.technique, tactics: w.tactics, games: w.games },
      notes: w.notes,
      isManual: w.is_manual,
    })),
    zones: (zones.data ?? []).map((z): ZoneRow => ({
      code: z.code,
      name_el: z.name_el,
      name_en: z.name_en,
      hr_text: z.hr_text,
      lactate_text: z.lactate_text,
      content_el: z.content_el,
      content_en: z.content_en,
      paceRatioFast: z.pace_ratio_fast == null ? null : Number(z.pace_ratio_fast),
      paceRatioSlow: z.pace_ratio_slow == null ? null : Number(z.pace_ratio_slow),
    })),
    groups: (groups.data ?? []).map((g): GroupRow => ({
      id: g.id,
      kind: g.kind as "level" | "swim",
      name: g.name,
      notes: g.notes,
      members: (members.data ?? []).filter((m) => m.group_id === g.id).map((m) => m.athlete_id),
    })),
  };
}
export type Periodization = NonNullable<Awaited<ReturnType<typeof getPeriodization>>>;

/** Planning tracks: the team's own age group first, then every age group that has targets. */
export function tracksOf(p: Periodization, locale: string): Track[] {
  const ids = [p.ownAgeGroupId, ...p.targets.map((t) => t.ageGroupId ?? p.ownAgeGroupId)];
  return [...new Set(ids)].map((id) => {
    const g = p.ageGroups.find((x) => x.id === id);
    return { id, name: g ? (locale === "en" ? g.name_en : g.name_el) : "—", profile: g?.profile ?? "u16" };
  });
}

/** Latest CSS (m/s) of each rostered athlete, from the most recent testing day with ≥ 2 CSS distances. */
export async function getLatestCss(teamSeasonId: string): Promise<Record<string, { css: number; date: string }>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ergo_results")
    .select("athlete_id, value, session:ergo_sessions!inner(id, test_date, team_season_id), test:ergo_tests!inner(code)")
    .eq("session.team_season_id", teamSeasonId)
    .in("test.code", Object.keys(CSS_DISTANCES))
    .limit(5000);
  if (error) throw error;
  const bySession = new Map<string, { athlete: string; date: string; times: { distance: number; seconds: number }[] }>();
  for (const r of data ?? []) {
    if (!r.session || !r.test) continue;
    const key = `${r.athlete_id}:${r.session.id}`;
    const e = bySession.get(key) ?? { athlete: r.athlete_id, date: r.session.test_date, times: [] };
    e.times.push({ distance: CSS_DISTANCES[r.test.code], seconds: Number(r.value) });
    bySession.set(key, e);
  }
  const out: Record<string, { css: number; date: string }> = {};
  for (const e of bySession.values()) {
    const c = computeCss(e.times);
    if (c && (!out[e.athlete] || out[e.athlete].date < e.date)) out[e.athlete] = { css: c.css, date: e.date };
  }
  return out;
}

/** Sessions of a team season starting in [fromIso, toIso). */
export async function getSessionsBetween(teamSeasonId: string, fromIso: string, toIso: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("training_sessions")
    .select("id, starts_at, ends_at, title, status")
    .eq("team_season_id", teamSeasonId)
    .gte("starts_at", fromIso)
    .lt("starts_at", toIso)
    .order("starts_at");
  if (error) throw error;
  return data ?? [];
}

/** Scheduled (not cancelled) matches of a team season starting in [fromIso, toIso), with Athens date and time. */
export async function getMatchesBetween(teamSeasonId: string, fromIso: string, toIso: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("matches")
    .select("id, starts_at, status, opponent:opponents(club_name, short_name)")
    .eq("team_season_id", teamSeasonId)
    .neq("status", "cancelled")
    .gte("starts_at", fromIso)
    .lt("starts_at", toIso)
    .order("starts_at");
  if (error) throw error;
  return (data ?? []).map((m) => ({
    id: m.id,
    ...isoToAthens(m.starts_at),
    opponent: m.opponent?.short_name ?? m.opponent?.club_name ?? "",
  }));
}
