"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getUserContext } from "@/lib/auth/context";
import { dbErrorKey, fail, ok, type ActionResult } from "@/lib/action-result";
import { athensToIso, athensToday } from "@/lib/dates";
import { fieldErrorsFrom } from "@/features/athletes/schemas";
import { addDays, mondayOf, overlaps } from "../domain/dates";
import { planTrack } from "../domain/plan";
import { planWeekSessions } from "../domain/week-template";
import {
  createSessionsSchema,
  groupSchema,
  targetSchema,
  weekSchema,
  type CreateSessionsInput,
  type GroupInput,
  type TargetInput,
  type WeekInput,
} from "../schemas";
import { getPeriodization, tracksOf, getMatchesBetween } from "./queries";

const uuid = z.string().uuid();

function revalidate() {
  revalidatePath("/training/periodization", "layout");
}

async function activeTeamSeason(need: "manage" | "coach") {
  const ctx = await getUserContext();
  const ts = ctx.activeTeamSeason;
  if (!ts || !(need === "manage" ? ts.canManage : ts.canCoach)) return null;
  return ts;
}

// ---------------------------------------------------------------------------
// Targets
// ---------------------------------------------------------------------------
export async function addTarget(input: TargetInput): Promise<ActionResult<{ id: string }>> {
  const parsed = targetSchema.safeParse(input);
  if (!parsed.success) return fail("validation", fieldErrorsFrom(parsed.error));
  const ts = await activeTeamSeason("manage");
  if (!ts) return fail("forbidden");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("season_targets")
    .insert({ team_season_id: ts.id, ...parsed.data })
    .select("id")
    .single();
  if (error || !data) return fail(dbErrorKey(error));
  revalidate();
  return ok({ id: data.id });
}

export async function deleteTarget(id: string): Promise<ActionResult<null>> {
  if (!uuid.safeParse(id).success) return fail("notFound");
  const supabase = await createClient();
  const { data, error } = await supabase.from("season_targets").delete().eq("id", id).select("id");
  if (error) return fail(dbErrorKey(error));
  if (!data?.length) return fail("forbidden");
  revalidate();
  return ok(null);
}

// ---------------------------------------------------------------------------
// Weekly plan
// ---------------------------------------------------------------------------
/**
 * (Re)builds the weekly plan of every track from this week to the end of the
 * season. Weeks the coach edited by hand (is_manual) and past weeks are kept.
 */
export async function generatePlan(): Promise<ActionResult<{ weeks: number }>> {
  const ts = await activeTeamSeason("manage");
  if (!ts) return fail("forbidden");
  const p = await getPeriodization(ts.id);
  if (!p) return fail("notFound");
  const from = mondayOf(athensToday() > p.season.startsOn ? athensToday() : p.season.startsOn);
  const supabase = await createClient();
  let count = 0;

  for (const track of tracksOf(p, "el")) {
    const targets = p.targets.filter((t) => (t.ageGroupId ?? p.ownAgeGroupId) === track.id);
    if (targets.length === 0) continue;
    const manual = new Set(p.weeks.filter((w) => w.ageGroupId === track.id && w.isManual).map((w) => w.weekStart));
    const plan = planTrack({ from, to: p.season.endsOn, targets, profile: track.profile }).filter(
      (w) => !manual.has(w.weekStart),
    );

    const del = await supabase
      .from("training_weeks")
      .delete()
      .eq("team_season_id", ts.id)
      .eq("age_group_id", track.id!)
      .eq("is_manual", false)
      .gte("week_start", from);
    if (del.error) return fail(dbErrorKey(del.error));
    if (plan.length === 0) continue;

    const ins = await supabase.from("training_weeks").insert(
      plan.map((w) => ({
        team_season_id: ts.id,
        age_group_id: track.id,
        week_start: w.weekStart,
        phase: w.phase,
        load: w.load,
        z1: w.zones[0],
        z2: w.zones[1],
        z3: w.zones[2],
        z4: w.zones[3],
        z5: w.zones[4],
        swim_long: w.content.swimLong,
        swim_short: w.content.swimShort,
        technique: w.content.technique,
        tactics: w.content.tactics,
        games: w.content.games,
      })),
    );
    if (ins.error) return fail(dbErrorKey(ins.error));
    count += plan.length;
  }
  revalidate();
  return ok({ weeks: count });
}

/** Coach's edit of one planned week; the generator will no longer overwrite it. */
export async function updateWeek(id: string, input: WeekInput): Promise<ActionResult<null>> {
  if (!uuid.safeParse(id).success) return fail("notFound");
  const parsed = weekSchema.safeParse(input);
  if (!parsed.success) return fail("validation", fieldErrorsFrom(parsed.error));
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("training_weeks")
    .update({ ...parsed.data, is_manual: true })
    .eq("id", id)
    .select("id");
  if (error) return fail(dbErrorKey(error));
  if (!data?.length) return fail("forbidden");
  revalidate();
  return ok(null);
}

/** Hands a week back to the generator (clears the manual flag; the next generation rewrites it). */
export async function resetWeek(id: string): Promise<ActionResult<null>> {
  if (!uuid.safeParse(id).success) return fail("notFound");
  const supabase = await createClient();
  const { data, error } = await supabase.from("training_weeks").update({ is_manual: false }).eq("id", id).select("id");
  if (error) return fail(dbErrorKey(error));
  if (!data?.length) return fail("forbidden");
  return generatePlan().then((r) => (r.ok ? ok(null) : r));
}

function addMinutes(hhmm: string, minutes: number): string {
  const [h, m] = hhmm.split(":").map(Number);
  const total = Math.min(23 * 60 + 59, h * 60 + m + minutes);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/**
 * Creates the week's training sessions (with plan blocks) from the planned week
 * of the team's own track. Refuses if the week already has sessions.
 */
export async function createWeekSessions(input: CreateSessionsInput): Promise<ActionResult<{ count: number }>> {
  const parsed = createSessionsSchema.safeParse(input);
  if (!parsed.success) return fail("validation", fieldErrorsFrom(parsed.error));
  const v = parsed.data;
  if (mondayOf(v.week_start) !== v.week_start) return fail("validation");
  const ts = await activeTeamSeason("coach");
  if (!ts) return fail("forbidden");
  const p = await getPeriodization(ts.id);
  if (!p) return fail("notFound");

  const week = p.weeks.find((w) => w.ageGroupId === p.ownAgeGroupId && w.weekStart === v.week_start);
  if (!week) return fail("noPlannedWeek");
  const sunday = addDays(v.week_start, 6);
  const compsOf = (trackId: string | null) =>
    p.targets.filter(
      (t) =>
        t.priority !== "C" &&
        (t.ageGroupId ?? p.ownAgeGroupId) === trackId &&
        overlaps(t.startsOn, t.endsOn, v.week_start, sunday),
    );
  const other = p.weeks.find((w) => w.ageGroupId !== p.ownAgeGroupId && w.weekStart === v.week_start);

  const supabase = await createClient();
  const existing = await supabase
    .from("training_sessions")
    .select("id", { count: "exact", head: true })
    .eq("team_season_id", ts.id)
    .neq("status", "cancelled")
    .gte("starts_at", athensToIso(v.week_start, "00:00"))
    .lt("starts_at", athensToIso(addDays(v.week_start, 7), "00:00"));
  if (existing.error) return fail(dbErrorKey(existing.error));
  if ((existing.count ?? 0) > 0) return fail("weekHasSessions");

  const planned = planWeekSessions({
    weekStart: v.week_start,
    primary: {
      phase: week.phase,
      load: week.load,
      content: week.content,
      competitions: compsOf(p.ownAgeGroupId),
      matches: (
        await getMatchesBetween(ts.id, athensToIso(v.week_start, "00:00"), athensToIso(addDays(v.week_start, 7), "00:00"))
      ).map((m) => m.date),
    },
    secondary: other && v.joint_days.length ? { phase: other.phase, competitions: compsOf(other.ageGroupId) } : null,
    amDays: v.am_days,
    jointDays: v.joint_days,
  });

  const t = await getTranslations("periodization");
  const otherName = other ? (p.ageGroups.find((g) => g.id === other.ageGroupId)?.name_el ?? "") : "";
  for (const s of planned) {
    const start = s.slot === "am" ? v.am_time : v.pm_time;
    const blocks = s.blocks.map((b, i) => ({
      position: i,
      title: b.zone ? `${t(`block.${b.kind}`)} (${b.zone})` : t(`block.${b.kind}`),
      minutes: b.minutes,
    }));
    const title = [t(`sessionKind.${s.kind}`), s.joint ? t("jointWith", { name: otherName }) : null].filter(Boolean).join(" · ");
    const objectives = [
      `${t(`phase.${week.phase}`)} · ${t("loadValue", { load: week.load })}`,
      ...blocks.map((b) => `${b.title} — ${b.minutes}'`),
    ].join("\n");
    const { data, error } = await supabase
      .from("training_sessions")
      .insert({
        team_season_id: ts.id,
        starts_at: athensToIso(s.date, start),
        ends_at: athensToIso(s.date, addMinutes(start, s.minutes)),
        title: title.slice(0, 120),
        objectives,
        intensity: s.intensity,
        focus: s.focus,
      })
      .select("id")
      .single();
    if (error || !data) return fail(dbErrorKey(error));
    const saved = await supabase.rpc("save_session_blocks", {
      p_session_id: data.id,
      p_blocks: blocks.map((b) => ({ title: b.title, minutes: b.minutes, drill_id: null, notes: null })),
    });
    if (saved.error) return fail(dbErrorKey(saved.error));
  }
  revalidatePath("/training");
  revalidate();
  return ok({ count: planned.length });
}

// ---------------------------------------------------------------------------
// Training groups
// ---------------------------------------------------------------------------
export async function createGroup(input: GroupInput): Promise<ActionResult<{ id: string }>> {
  const parsed = groupSchema.safeParse(input);
  if (!parsed.success) return fail("validation", fieldErrorsFrom(parsed.error));
  const ts = await activeTeamSeason("coach");
  if (!ts) return fail("forbidden");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("training_groups")
    .insert({ team_season_id: ts.id, ...parsed.data })
    .select("id")
    .single();
  if (error || !data) return fail(dbErrorKey(error));
  revalidate();
  return ok({ id: data.id });
}

export async function deleteGroup(id: string): Promise<ActionResult<null>> {
  if (!uuid.safeParse(id).success) return fail("notFound");
  const supabase = await createClient();
  const { data, error } = await supabase.from("training_groups").delete().eq("id", id).select("id");
  if (error) return fail(dbErrorKey(error));
  if (!data?.length) return fail("forbidden");
  revalidate();
  return ok(null);
}

/** Replaces the members of a group. An athlete already in another group of the same kind is moved. */
export async function setGroupMembers(groupId: string, athleteIds: string[]): Promise<ActionResult<null>> {
  if (!uuid.safeParse(groupId).success) return fail("notFound");
  const ids = z.array(uuid).max(60).safeParse(athleteIds);
  if (!ids.success) return fail("validation");
  const supabase = await createClient();
  const { data: group, error: gErr } = await supabase
    .from("training_groups")
    .select("id, kind, team_season_id")
    .eq("id", groupId)
    .maybeSingle();
  if (gErr) return fail(dbErrorKey(gErr));
  if (!group) return fail("notFound");

  const { data: sameKind, error: kErr } = await supabase
    .from("training_groups")
    .select("id")
    .eq("team_season_id", group.team_season_id)
    .eq("kind", group.kind);
  if (kErr) return fail(dbErrorKey(kErr));
  const del1 = await supabase.from("training_group_members").delete().eq("group_id", groupId);
  if (del1.error) return fail(dbErrorKey(del1.error));
  if (ids.data.length) {
    const del2 = await supabase
      .from("training_group_members")
      .delete()
      .in(
        "group_id",
        (sameKind ?? []).map((g) => g.id),
      )
      .in("athlete_id", ids.data);
    if (del2.error) return fail(dbErrorKey(del2.error));
    const ins = await supabase
      .from("training_group_members")
      .insert(ids.data.map((a) => ({ group_id: groupId, athlete_id: a, team_season_id: group.team_season_id })));
    if (ins.error) return fail(dbErrorKey(ins.error));
  }
  revalidate();
  return ok(null);
}
