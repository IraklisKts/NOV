import "server-only";
import { z } from "zod";
import { athensToday } from "@/lib/dates";
import { addDays, mondayOf, overlaps } from "@/features/periodization/domain/dates";
import { defineTool, type ToolCtx } from "./registry";

/*
 * Team-level tools (Phase A). They return plan, schedule and aggregate information
 * only: no athlete names, dates of birth, attendance or results of individuals.
 */

async function teamSeasonInfo(ctx: ToolCtx) {
  const { data, error } = await ctx.supabase
    .from("team_seasons")
    .select(
      "id, team:teams(name, age_group_id, age_group:age_groups(name_el, name_en, training_profile)), season:seasons(name, starts_on, ends_on)",
    )
    .eq("id", ctx.teamSeasonId!)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export const getTeamContext = defineTool({
  name: "get_team_context",
  description:
    "The active team season: team and age group (with its training profile), season dates, squad size and number of goalkeepers (counts only), " +
    "the current planned training week (phase, load 1–10, zone split Z1–Z5 %, content split %), the next season targets (competitions) and the next scheduled match. " +
    "Never returns athlete names, ages or individual data.",
  input: z.object({}).strict(),
  contexts: ["coach"],
  needsTeamSeason: true,
  handler: async (_input, ctx) => {
    const today = athensToday();
    const ts = await teamSeasonInfo(ctx);
    if (!ts) return { data: { error: "team_season_not_visible" }, summary: { ok: false } };
    const monday = mondayOf(today);
    const [roster, week, targets, match] = await Promise.all([
      ctx.supabase
        .from("athlete_team_assignments")
        .select("athlete:athletes(position, status)")
        .eq("team_season_id", ctx.teamSeasonId!)
        .lte("starts_on", today)
        .or(`ends_on.is.null,ends_on.gte.${today}`),
      ctx.supabase
        .from("training_weeks")
        .select("week_start, phase, load, z1, z2, z3, z4, z5, swim_long, swim_short, technique, tactics, games, is_manual")
        .eq("team_season_id", ctx.teamSeasonId!)
        .eq("week_start", monday)
        .eq("age_group_id", ts.team?.age_group_id ?? "")
        .maybeSingle(),
      ctx.supabase
        .from("season_targets")
        .select("title, kind, priority, starts_on, ends_on, age_group:age_groups(name_en)")
        .eq("team_season_id", ctx.teamSeasonId!)
        .gte("ends_on", today)
        .order("starts_on")
        .limit(5),
      ctx.supabase
        .from("matches")
        .select("starts_at, is_home, status, opponent:opponents(short_name, club_name), competition:competitions(name)")
        .eq("team_season_id", ctx.teamSeasonId!)
        .gte("starts_at", new Date().toISOString())
        .neq("status", "cancelled")
        .order("starts_at")
        .limit(1)
        .maybeSingle(),
    ]);
    for (const r of [roster, week, targets, match]) if (r.error) throw r.error;
    const active = (roster.data ?? []).filter((r) => r.athlete && r.athlete.status !== "left_club");
    const w = week.data;
    return {
      data: {
        today,
        team: ts.team?.name ?? null,
        season: ts.season ? { name: ts.season.name, starts_on: ts.season.starts_on, ends_on: ts.season.ends_on } : null,
        age_group: ts.team?.age_group
          ? { name: ts.team.age_group.name_en, training_profile: ts.team.age_group.training_profile }
          : null,
        squad: { athletes: active.length, goalkeepers: active.filter((r) => r.athlete!.position === "goalkeeper").length },
        current_week: w
          ? {
              week_start: w.week_start,
              phase: w.phase,
              load_1_to_10: w.load,
              zones_percent: { Z1: w.z1, Z2: w.z2, Z3: w.z3, Z4: w.z4, Z5: w.z5 },
              content_percent: {
                swim_long: w.swim_long,
                swim_short: w.swim_short,
                technique: w.technique,
                tactics: w.tactics,
                games: w.games,
              },
              edited_by_coach: w.is_manual,
            }
          : null,
        next_targets: (targets.data ?? []).map((x) => ({
          title: x.title,
          kind: x.kind,
          priority: x.priority,
          starts_on: x.starts_on,
          ends_on: x.ends_on,
          age_group: x.age_group?.name_en ?? null,
        })),
        next_match: match.data
          ? {
              starts_at: match.data.starts_at,
              home: match.data.is_home,
              opponent: match.data.opponent?.short_name ?? match.data.opponent?.club_name ?? null,
              competition: match.data.competition?.name ?? null,
            }
          : null,
      },
      summary: { athletes: active.length, has_week: Boolean(w) },
    };
  },
});

export const getPeriodizationPlan = defineTool({
  name: "get_periodization_plan",
  description:
    "The season's periodisation plan between two dates (max 26 weeks): for each week and planning track (age group), the phase, load 1–10, " +
    "zone split Z1–Z5 % and content split %, whether the coach edited it, plus the season targets in that range. " +
    "Phases: general_prep, specific_prep, pre_competition, taper, competition, recovery. No athlete data.",
  input: z
    .object({
      from: z.iso.date().describe("YYYY-MM-DD"),
      to: z.iso.date().describe("YYYY-MM-DD"),
    })
    .strict(),
  contexts: ["coach"],
  needsTeamSeason: true,
  handler: async (input, ctx) => {
    const from = mondayOf(input.from <= input.to ? input.from : input.to);
    const to = [input.to, addDays(from, 26 * 7 - 1)].sort()[0]!;
    const [weeks, targets, groups] = await Promise.all([
      ctx.supabase
        .from("training_weeks")
        .select(
          "week_start, age_group_id, phase, load, z1, z2, z3, z4, z5, swim_long, swim_short, technique, tactics, games, is_manual",
        )
        .eq("team_season_id", ctx.teamSeasonId!)
        .gte("week_start", from)
        .lte("week_start", to)
        .order("week_start"),
      ctx.supabase
        .from("season_targets")
        .select("title, kind, priority, starts_on, ends_on, age_group_id")
        .eq("team_season_id", ctx.teamSeasonId!)
        .order("starts_on"),
      ctx.supabase.from("age_groups").select("id, name_en, training_profile").eq("organization_id", ctx.organizationId),
    ]);
    for (const r of [weeks, targets, groups]) if (r.error) throw r.error;
    const track = (id: string | null) => groups.data?.find((g) => g.id === id)?.name_en ?? "own team";
    const rows = (weeks.data ?? []).map((w) => ({
      week_start: w.week_start,
      track: track(w.age_group_id),
      phase: w.phase,
      load: w.load,
      zones: [w.z1, w.z2, w.z3, w.z4, w.z5],
      content: { swim_long: w.swim_long, swim_short: w.swim_short, technique: w.technique, tactics: w.tactics, games: w.games },
      edited_by_coach: w.is_manual,
    }));
    return {
      data: {
        from,
        to,
        truncated_to_26_weeks: to !== input.to && input.to > to,
        weeks: rows,
        targets: (targets.data ?? [])
          .filter((x) => overlaps(x.starts_on, x.ends_on, from, to))
          .map((x) => ({
            title: x.title,
            kind: x.kind,
            priority: x.priority,
            starts_on: x.starts_on,
            ends_on: x.ends_on,
            track: track(x.age_group_id),
          })),
      },
      summary: { weeks: rows.length },
    };
  },
});

export const searchDrills = defineTool({
  name: "search_drills",
  description:
    "Searches the club's drill library (name, objective, description) and returns at most 10 drills with objective, short description, difficulty 1–5, " +
    "duration, equipment and athlete numbers. Suggest club drills by name when they fit; say so when none fit. No athlete data.",
  input: z
    .object({
      query: z.string().max(120).nullable().describe("keywords, Greek or English, or null for recent drills"),
      limit: z.number().int().min(1).max(10),
    })
    .strict(),
  contexts: ["coach"],
  handler: async (input, ctx) => {
    let q = ctx.supabase
      .from("drills")
      .select("name, objective, description, difficulty, duration_minutes, equipment, min_athletes, max_athletes")
      .eq("organization_id", ctx.organizationId)
      .is("archived_at", null)
      .order("updated_at", { ascending: false })
      .limit(input.limit);
    if (input.query?.trim()) {
      const words = input.query
        .normalize("NFD")
        .replace(/\p{Diacritic}/gu, "")
        .toLowerCase()
        .replace(/ς/g, "σ")
        .split(/[^\p{L}\p{N}]+/u)
        .filter((w) => w.length > 2)
        .slice(0, 5);
      if (words.length) q = q.or(words.map((w) => `search_text.ilike.%${w}%`).join(","));
    }
    const { data, error } = await q;
    if (error) throw error;
    const drills = (data ?? []).map((d) => ({
      name: d.name,
      objective: d.objective,
      description: d.description && d.description.length > 600 ? `${d.description.slice(0, 600)}…` : d.description,
      difficulty: d.difficulty,
      minutes: d.duration_minutes,
      equipment: d.equipment,
      athletes: d.min_athletes || d.max_athletes ? [d.min_athletes, d.max_athletes] : null,
    }));
    return { data: { drills }, summary: { hits: drills.length } };
  },
});
