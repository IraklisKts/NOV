"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getUserContext } from "@/lib/auth/context";
import { dbErrorKey, fail, ok, type ActionResult } from "@/lib/action-result";
import { fieldErrorsFrom } from "@/features/athletes/schemas";
import { ergoResultSchema, ergoSessionSchema, ergoTestSchema, type ErgoSessionInput, type ErgoTestInput } from "../schemas";

const uuid = z.string().uuid();

export async function createErgoSession(input: ErgoSessionInput): Promise<ActionResult<{ id: string }>> {
  const parsed = ergoSessionSchema.safeParse(input);
  if (!parsed.success) return fail("validation", fieldErrorsFrom(parsed.error));
  const ctx = await getUserContext();
  const ts = ctx.activeTeamSeason;
  if (!ts?.canCoach) return fail("forbidden");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_ergo_session", {
    p_team_season_id: ts.id,
    p_test_date: parsed.data.test_date,
    p_title: parsed.data.title,
    p_notes: parsed.data.notes,
    p_test_ids: parsed.data.test_ids,
  });
  if (error || !data) return fail(dbErrorKey(error));
  revalidatePath("/ergometrics");
  return ok({ id: data });
}

export async function updateErgoSession(
  id: string,
  input: { title: string; notes: string; test_date: string },
): Promise<ActionResult<null>> {
  if (!uuid.safeParse(id).success) return fail("notFound");
  const parsed = ergoSessionSchema.omit({ test_ids: true }).safeParse(input);
  if (!parsed.success) return fail("validation", fieldErrorsFrom(parsed.error));
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ergo_sessions")
    .update({ title: parsed.data.title || null, notes: parsed.data.notes || null, test_date: parsed.data.test_date })
    .eq("id", id)
    .select("id");
  if (error) return fail(dbErrorKey(error));
  if (!data?.length) return fail("forbidden");
  revalidatePath("/ergometrics");
  revalidatePath(`/ergometrics/${id}`);
  return ok(null);
}

export async function addSessionTest(sessionId: string, testId: string): Promise<ActionResult<null>> {
  if (!uuid.safeParse(sessionId).success || !uuid.safeParse(testId).success) return fail("notFound");
  const supabase = await createClient();
  const { count } = await supabase
    .from("ergo_session_tests")
    .select("test_id", { count: "exact", head: true })
    .eq("session_id", sessionId);
  const { error } = await supabase
    .from("ergo_session_tests")
    .insert({ session_id: sessionId, test_id: testId, position: count ?? 0 });
  if (error) return fail(dbErrorKey(error));
  revalidatePath(`/ergometrics/${sessionId}`);
  return ok(null);
}

export async function deleteErgoSession(id: string): Promise<ActionResult<null>> {
  if (!uuid.safeParse(id).success) return fail("notFound");
  const supabase = await createClient();
  const { data, error } = await supabase.from("ergo_sessions").delete().eq("id", id).select("id");
  if (error) return fail(dbErrorKey(error));
  if (!data?.length) return fail("forbidden");
  revalidatePath("/ergometrics");
  return ok(null);
}

/** Saves (or clears, with value = null) one cell of the entry grid. */
export async function saveErgoResult(input: z.input<typeof ergoResultSchema>): Promise<ActionResult<null>> {
  const parsed = ergoResultSchema.safeParse(input);
  if (!parsed.success) return fail("validation");
  const { session_id, test_id, athlete_id, value } = parsed.data;
  const supabase = await createClient();
  const { error } =
    value == null
      ? await supabase
          .from("ergo_results")
          .delete()
          .eq("session_id", session_id)
          .eq("test_id", test_id)
          .eq("athlete_id", athlete_id)
      : await supabase
          .from("ergo_results")
          .upsert({ session_id, test_id, athlete_id, value }, { onConflict: "session_id,test_id,athlete_id" });
  if (error) return fail(dbErrorKey(error));
  return ok(null);
}

export async function saveErgoTest(id: string | null, input: ErgoTestInput): Promise<ActionResult<null>> {
  if (id && !uuid.safeParse(id).success) return fail("notFound");
  const parsed = ergoTestSchema.safeParse(input);
  if (!parsed.success) return fail("validation", fieldErrorsFrom(parsed.error));
  const ctx = await getUserContext();
  const orgId = ctx.activeTeamSeason?.organizationId;
  if (!orgId) return fail("forbidden");
  const v = { ...parsed.data, protocol: parsed.data.protocol || null };
  const supabase = await createClient();
  if (id) {
    const { data, error } = await supabase.from("ergo_tests").update(v).eq("id", id).select("id");
    if (error) return fail(dbErrorKey(error));
    if (!data?.length) return fail("forbidden");
  } else {
    const code = `custom_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
    const { error } = await supabase.from("ergo_tests").insert({ ...v, organization_id: orgId, code, sort_order: 500 });
    if (error) return fail(dbErrorKey(error));
  }
  revalidatePath("/ergometrics/tests");
  return ok(null);
}

export async function setErgoTestArchived(id: string, archived: boolean): Promise<ActionResult<null>> {
  if (!uuid.safeParse(id).success) return fail("notFound");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ergo_tests")
    .update({ archived_at: archived ? new Date().toISOString() : null })
    .eq("id", id)
    .select("id");
  if (error) return fail(dbErrorKey(error));
  if (!data?.length) return fail("forbidden");
  revalidatePath("/ergometrics/tests");
  return ok(null);
}

/** Sets (or clears, with target = null) the club standard of a test for an age group. */
export async function saveErgoTarget(
  testId: string,
  ageGroupId: string,
  target: number | null,
  basic: number | null,
): Promise<ActionResult<null>> {
  if (!uuid.safeParse(testId).success || !uuid.safeParse(ageGroupId).success) return fail("notFound");
  const num = z.number().min(0).max(99999).nullable();
  if (!num.safeParse(target).success || !num.safeParse(basic).success) return fail("validation");
  const supabase = await createClient();
  const { error } =
    target == null
      ? await supabase.from("ergo_targets").delete().eq("test_id", testId).eq("age_group_id", ageGroupId)
      : await supabase
          .from("ergo_targets")
          .upsert(
            { test_id: testId, age_group_id: ageGroupId, target_value: target, basic_value: basic },
            { onConflict: "test_id,age_group_id" },
          );
  if (error) return fail(error.code === "23514" ? "targetOrder" : dbErrorKey(error));
  revalidatePath("/ergometrics", "layout");
  return ok(null);
}
