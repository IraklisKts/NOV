"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getUserContext } from "@/lib/auth/context";
import { dbErrorKey, fail, ok, type ActionResult } from "@/lib/action-result";
import { athensToIso } from "@/lib/dates";
import { fieldErrorsFrom } from "@/features/athletes/schemas";
import {
  attendanceSchema,
  seriesSchema,
  sessionSchema,
  type AttendanceInput,
  type SeriesInput,
  type SessionInput,
} from "../schemas";

const uuid = z.string().uuid();

function revalidateTraining(sessionId?: string) {
  revalidatePath("/training");
  revalidatePath("/dashboard");
  if (sessionId) revalidatePath(`/training/${sessionId}`);
}

export async function createSession(input: SessionInput): Promise<ActionResult<{ id: string }>> {
  const parsed = sessionSchema.safeParse(input);
  if (!parsed.success) return fail("validation", fieldErrorsFrom(parsed.error));
  const ctx = await getUserContext();
  const ts = ctx.activeTeamSeason;
  if (!ts?.canCoach) return fail("forbidden");

  const v = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("training_sessions")
    .insert({
      team_season_id: ts.id,
      starts_at: athensToIso(v.date, v.start_time),
      ends_at: athensToIso(v.date, v.end_time),
      venue_id: v.venue_id,
      title: v.title,
      objectives: v.objectives,
      description: v.description,
      intensity: v.intensity,
      focus: v.focus,
    })
    .select("id")
    .single();
  if (error || !data) return fail(dbErrorKey(error));
  revalidateTraining();
  return ok({ id: data.id });
}

export async function updateSession(id: string, input: SessionInput): Promise<ActionResult<null>> {
  if (!uuid.safeParse(id).success) return fail("notFound");
  const parsed = sessionSchema.safeParse(input);
  if (!parsed.success) return fail("validation", fieldErrorsFrom(parsed.error));
  const v = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("training_sessions")
    .update({
      starts_at: athensToIso(v.date, v.start_time),
      ends_at: athensToIso(v.date, v.end_time),
      venue_id: v.venue_id,
      title: v.title,
      objectives: v.objectives,
      description: v.description,
      intensity: v.intensity,
      focus: v.focus,
      is_series_exception: true,
    })
    .eq("id", id)
    .select("id");
  if (error) return fail(dbErrorKey(error));
  if (!data?.length) return fail("forbidden");
  revalidateTraining(id);
  return ok(null);
}

export async function createSeries(input: SeriesInput): Promise<ActionResult<{ count: number }>> {
  const parsed = seriesSchema.safeParse(input);
  if (!parsed.success) return fail("validation", fieldErrorsFrom(parsed.error));
  const ctx = await getUserContext();
  const ts = ctx.activeTeamSeason;
  if (!ts?.canCoach) return fail("forbidden");
  const v = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_training_series", {
    p_team_season_id: ts.id,
    p_weekdays: v.weekdays,
    p_starts_on: v.starts_on,
    p_until: v.until,
    p_start_time: v.start_time,
    p_end_time: v.end_time,
    p_venue_id: v.venue_id ?? undefined,
    p_title: v.title ?? undefined,
    p_objectives: v.objectives ?? undefined,
  });
  if (error) return fail(error.code === "23514" ? "invalid" : dbErrorKey(error));
  revalidateTraining();
  return ok({ count: data ?? 0 });
}

export async function setSessionStatus(id: string, status: "scheduled" | "completed" | "cancelled"): Promise<ActionResult<null>> {
  if (!uuid.safeParse(id).success || !["scheduled", "completed", "cancelled"].includes(status)) return fail("validation");
  const supabase = await createClient();
  const { data, error } = await supabase.from("training_sessions").update({ status }).eq("id", id).select("id");
  if (error) return fail(dbErrorKey(error));
  if (!data?.length) return fail("forbidden");
  revalidateTraining(id);
  return ok(null);
}

export async function cancelSeriesFrom(sessionId: string): Promise<ActionResult<{ count: number }>> {
  if (!uuid.safeParse(sessionId).success) return fail("notFound");
  const supabase = await createClient();
  const { data: s } = await supabase.from("training_sessions").select("series_id, starts_at").eq("id", sessionId).maybeSingle();
  if (!s?.series_id) return fail("notFound");
  const { data, error } = await supabase.rpc("cancel_series_from", { p_series_id: s.series_id, p_from: s.starts_at });
  if (error) return fail(dbErrorKey(error));
  revalidateTraining(sessionId);
  return ok({ count: data ?? 0 });
}

export async function recordAttendance(input: AttendanceInput): Promise<ActionResult<null>> {
  const parsed = attendanceSchema.safeParse(input);
  if (!parsed.success) return fail("validation");
  const v = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from("training_attendance").upsert(
    {
      session_id: v.session_id,
      athlete_id: v.athlete_id,
      status: v.status,
      minutes_late: v.status === "late" ? v.minutes_late : null,
      ...(v.status === "absent" || v.status === "excused" ? { rpe: null } : {}),
      // organization_id & team_season_id are derived from the session by a trigger
    },
    { onConflict: "session_id,athlete_id" },
  );
  if (error) return fail(dbErrorKey(error));
  revalidatePath(`/training/${v.session_id}`);
  return ok(null);
}

/** Athlete's perceived effort (1–10) for a session she trained in; null clears it. */
export async function setAthleteRpe(sessionId: string, athleteId: string, rpe: number | null): Promise<ActionResult<null>> {
  const parsed = z.number().int().min(1).max(10).nullable().safeParse(rpe);
  if (!uuid.safeParse(sessionId).success || !uuid.safeParse(athleteId).success || !parsed.success) return fail("validation");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("training_attendance")
    .update({ rpe: parsed.data })
    .eq("session_id", sessionId)
    .eq("athlete_id", athleteId)
    .in("status", ["present", "late"])
    .select("athlete_id");
  if (error) return fail(dbErrorKey(error));
  if (!data?.length) return fail("forbidden");
  revalidatePath(`/training/${sessionId}`);
  revalidatePath("/training/load");
  return ok(null);
}

/**
 * Gives every athlete who trained (present / late) and has no RPE yet the same value,
 * so the coach only corrects the exceptions. Returns the athletes that were updated.
 */
export async function setRpeForUnrated(sessionId: string, rpe: number): Promise<ActionResult<string[]>> {
  const parsed = z.number().int().min(1).max(10).safeParse(rpe);
  if (!uuid.safeParse(sessionId).success || !parsed.success) return fail("validation");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("training_attendance")
    .update({ rpe: parsed.data })
    .eq("session_id", sessionId)
    .is("rpe", null)
    .in("status", ["present", "late"])
    .select("athlete_id");
  if (error) return fail(dbErrorKey(error));
  revalidatePath(`/training/${sessionId}`);
  revalidatePath("/training/load");
  return ok((data ?? []).map((r) => r.athlete_id));
}

/** Marks every roster athlete without a record as present. */
export async function markAllPresent(sessionId: string, athleteIds: string[]): Promise<ActionResult<null>> {
  if (!uuid.safeParse(sessionId).success || !z.array(uuid).max(60).safeParse(athleteIds).success) return fail("validation");
  if (athleteIds.length === 0) return ok(null);
  const supabase = await createClient();
  const { error } = await supabase.from("training_attendance").upsert(
    athleteIds.map((athlete_id) => ({
      session_id: sessionId,
      athlete_id,
      status: "present" as const,
    })),
    { onConflict: "session_id,athlete_id", ignoreDuplicates: true },
  );
  if (error) return fail(dbErrorKey(error));
  revalidatePath(`/training/${sessionId}`);
  return ok(null);
}

export async function addSessionNote(sessionId: string, body: string): Promise<ActionResult<null>> {
  const text = z.string().trim().min(1).max(5000).safeParse(body);
  if (!uuid.safeParse(sessionId).success || !text.success) return fail("validation");
  const ctx = await getUserContext();
  const supabase = await createClient();
  const { error } = await supabase.from("session_notes").insert({
    session_id: sessionId,
    body: text.data,
    author_id: ctx.userId,
  });
  if (error) return fail(dbErrorKey(error));
  revalidatePath(`/training/${sessionId}`);
  return ok(null);
}

/** Coach's rating of how the session went (1–5) or null to clear. */
export async function rateSession(sessionId: string, rating: number | null): Promise<ActionResult<null>> {
  if (!uuid.safeParse(sessionId).success) return fail("notFound");
  if (rating != null && !z.number().int().min(1).max(5).safeParse(rating).success) return fail("validation");
  const supabase = await createClient();
  const { data, error } = await supabase.from("training_sessions").update({ rating }).eq("id", sessionId).select("id");
  if (error) return fail(dbErrorKey(error));
  if (!data?.length) return fail("forbidden");
  revalidatePath(`/training/${sessionId}`);
  revalidatePath("/training/load");
  return ok(null);
}

/** How hard the session was (1–10), given on its own when closing it; null clears it. */
export async function setSessionIntensity(sessionId: string, intensity: number | null): Promise<ActionResult<null>> {
  const parsed = z.number().int().min(1).max(10).nullable().safeParse(intensity);
  if (!uuid.safeParse(sessionId).success || !parsed.success) return fail("validation");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("training_sessions")
    .update({ intensity: parsed.data })
    .eq("id", sessionId)
    .select("id");
  if (error) return fail(dbErrorKey(error));
  if (!data?.length) return fail("forbidden");
  revalidateTraining(sessionId);
  revalidatePath("/training/load");
  return ok(null);
}

/** Copies a week's sessions (with plans) to another week of the active team season. */
export async function copyWeek(fromMonday: string, toMonday: string): Promise<ActionResult<{ count: number }>> {
  const date = z.iso.date();
  if (!date.safeParse(fromMonday).success || !date.safeParse(toMonday).success) return fail("validation");
  const ctx = await getUserContext();
  const ts = ctx.activeTeamSeason;
  if (!ts?.canCoach) return fail("forbidden");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("copy_training_week", {
    p_team_season_id: ts.id,
    p_from_monday: fromMonday,
    p_to_monday: toMonday,
  });
  if (error) return fail(dbErrorKey(error));
  revalidateTraining();
  return ok({ count: data ?? 0 });
}
