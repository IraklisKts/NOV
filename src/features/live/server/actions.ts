"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { dbErrorKey, fail, ok, type ActionResult } from "@/lib/action-result";
import { liveEventSchema, type LiveEvent } from "../schemas";

const uuid = z.string().uuid();

/** Kick-off: copies the final plan into the match roster and marks the match live. */
export async function startLiveMatch(matchId: string): Promise<ActionResult<{ players: number }>> {
  if (!uuid.safeParse(matchId).success) return fail("notFound");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("start_live_match", { p_match_id: matchId });
  if (error) return fail(error.message === "no_final_plan" ? "noFinalPlan" : dbErrorKey(error));
  revalidatePath(`/matches/${matchId}`, "layout");
  return ok({ players: data ?? 0 });
}

/**
 * Stores queued events. Ids are generated on the device, so re-sending after a
 * lost connection is harmless (insert … on conflict do nothing).
 */
export async function recordEvents(events: LiveEvent[]): Promise<ActionResult<{ stored: number }>> {
  const parsed = z.array(liveEventSchema).min(1).max(200).safeParse(events);
  if (!parsed.success) return fail("validation");
  const supabase = await createClient();
  const { error } = await supabase.from("match_events").upsert(parsed.data, { onConflict: "id", ignoreDuplicates: true });
  if (error) return fail(dbErrorKey(error));
  return ok({ stored: parsed.data.length });
}

export async function voidEvent(eventId: string, reason?: string): Promise<ActionResult<null>> {
  if (!uuid.safeParse(eventId).success) return fail("notFound");
  const supabase = await createClient();
  const { error } = await supabase.rpc("void_match_event", { p_event_id: eventId, p_reason: reason?.slice(0, 200) ?? undefined });
  if (error) return fail(dbErrorKey(error));
  return ok(null);
}

export async function verifyMatchStats(matchId: string): Promise<ActionResult<null>> {
  if (!uuid.safeParse(matchId).success) return fail("notFound");
  const supabase = await createClient();
  const { error } = await supabase.rpc("verify_match_stats", { p_match_id: matchId });
  if (error) return fail(dbErrorKey(error));
  revalidatePath(`/matches/${matchId}`, "layout");
  revalidatePath("/analytics");
  return ok(null);
}

export async function reopenMatchStats(matchId: string): Promise<ActionResult<null>> {
  if (!uuid.safeParse(matchId).success) return fail("notFound");
  const supabase = await createClient();
  const { error } = await supabase.rpc("reopen_match_stats", { p_match_id: matchId });
  if (error) return fail(dbErrorKey(error));
  revalidatePath(`/matches/${matchId}`, "layout");
  revalidatePath("/analytics");
  return ok(null);
}
