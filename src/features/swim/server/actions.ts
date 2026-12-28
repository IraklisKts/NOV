"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { dbErrorKey, fail, ok, type ActionResult } from "@/lib/action-result";
import { swumSetsSchema, type SwumSet } from "../domain/swum";

/** Replaces the swum sets of a session (coaches of the team season; enforced by RLS). */
export async function saveSwumSets(sessionId: string, sets: SwumSet[]): Promise<ActionResult<{ metres: number }>> {
  const parsed = swumSetsSchema.safeParse(sets);
  if (!z.uuid().safeParse(sessionId).success || !parsed.success) return fail("validation");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_session_swim_sets", { p_session_id: sessionId, p_sets: parsed.data });
  if (error) return fail(dbErrorKey(error));
  revalidatePath(`/training/${sessionId}`);
  revalidatePath("/training/swim");
  return ok({ metres: data ?? 0 });
}
