"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getUserContext } from "@/lib/auth/context";
import { dbErrorKey, fail, ok, type ActionResult } from "@/lib/action-result";
import { blocksSchema, templateSchema, type Block, type TemplateInput } from "./schemas";

const uuid = z.string().uuid();

export async function saveSessionPlan(sessionId: string, blocks: Block[]): Promise<ActionResult<null>> {
  const parsed = blocksSchema.safeParse(blocks);
  if (!uuid.safeParse(sessionId).success || !parsed.success) return fail("validation");
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_session_blocks", { p_session_id: sessionId, p_blocks: parsed.data });
  if (error) return fail(dbErrorKey(error));
  revalidatePath(`/training/${sessionId}`);
  return ok(null);
}

/** Copies a template into the session and returns the session's new blocks. */
export async function applyTemplate(sessionId: string, planId: string): Promise<ActionResult<Block[]>> {
  if (!uuid.safeParse(sessionId).success || !uuid.safeParse(planId).success) return fail("validation");
  const supabase = await createClient();
  const { error } = await supabase.rpc("apply_plan_to_session", { p_plan_id: planId, p_session_id: sessionId });
  if (error) return fail(dbErrorKey(error));
  const { data, error: readError } = await supabase
    .from("session_blocks")
    .select("title, minutes, drill_id, notes")
    .eq("session_id", sessionId)
    .order("position");
  if (readError) return fail(dbErrorKey(readError));
  revalidatePath(`/training/${sessionId}`);
  return ok(data ?? []);
}

export async function saveTemplate(id: string | null, input: TemplateInput): Promise<ActionResult<{ id: string }>> {
  if (id && !uuid.safeParse(id).success) return fail("notFound");
  const parsed = templateSchema.safeParse(input);
  if (!parsed.success) return fail("validation");
  const ctx = await getUserContext();
  const orgId = ctx.activeTeamSeason?.organizationId ?? ctx.organizations[0]?.id;
  if (!orgId) return fail("forbidden");
  const v = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_training_plan", {
    // null = create (generated types mark the uuid as required)
    p_id: (id ?? null) as unknown as string,
    p_organization_id: orgId,
    p_name: v.name,
    p_description: v.description,
    p_visibility: v.visibility,
    p_blocks: v.blocks,
  });
  if (error || !data) return fail(dbErrorKey(error));
  revalidatePath("/training/plans");
  return ok({ id: data });
}

export async function deleteTemplate(id: string): Promise<ActionResult<null>> {
  if (!uuid.safeParse(id).success) return fail("notFound");
  const supabase = await createClient();
  const { data, error } = await supabase.from("training_plans").delete().eq("id", id).select("id");
  if (error) return fail(dbErrorKey(error));
  if (!data?.length) return fail("forbidden");
  revalidatePath("/training/plans");
  return ok(null);
}
