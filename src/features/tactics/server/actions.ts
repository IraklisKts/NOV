"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getUserContext } from "@/lib/auth/context";
import { dbErrorKey, fail, ok, type ActionResult } from "@/lib/action-result";
import { frameSchema, type Frame } from "../domain/frame";
import { presetFrame } from "../domain/presets";
import { tacticMetaSchema, type TacticMeta } from "../schemas";

const uuid = z.string().uuid();

async function orgId() {
  const ctx = await getUserContext();
  return ctx.activeTeamSeason?.organizationId ?? ctx.organizations[0]?.id ?? null;
}

async function save(id: string | null, meta: TacticMeta, frames: Frame[], duplicatedFrom?: string) {
  const org = await orgId();
  if (!org) return fail("forbidden");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_tactic", {
    // null = create (generated types mark the uuid as required)
    p_id: (id ?? null) as unknown as string,
    p_organization_id: org,
    p_meta: { ...meta, duplicated_from_id: duplicatedFrom ?? null },
    p_frames: frames,
  });
  if (error || !data) return fail(dbErrorKey(error));
  revalidatePath("/tactics");
  return ok({ id: data as string });
}

/** Creates a play from a situation preset (one frame). */
export async function createTactic(meta: TacticMeta): Promise<ActionResult<{ id: string }>> {
  const parsed = tacticMetaSchema.safeParse(meta);
  if (!parsed.success) return fail("validation");
  const frame: Frame = { duration_ms: 1500, caption: null, data: presetFrame(parsed.data.situation, parsed.data.pool_length_m) };
  return save(null, parsed.data, [frame]);
}

export async function saveTactic(id: string, meta: TacticMeta, frames: Frame[]): Promise<ActionResult<{ id: string }>> {
  if (!uuid.safeParse(id).success) return fail("notFound");
  const m = tacticMetaSchema.safeParse(meta);
  const f = z.array(frameSchema).min(1).max(50).safeParse(frames);
  if (!m.success || !f.success) return fail("validation");
  const r = await save(id, m.data, f.data);
  if (r.ok) revalidatePath(`/tactics/${id}`);
  return r;
}

export async function duplicateTactic(id: string, meta: TacticMeta, frames: Frame[]): Promise<ActionResult<{ id: string }>> {
  if (!uuid.safeParse(id).success) return fail("notFound");
  const m = tacticMetaSchema.safeParse(meta);
  const f = z.array(frameSchema).min(1).max(50).safeParse(frames);
  if (!m.success || !f.success) return fail("validation");
  return save(null, { ...m.data, visibility: "private" }, f.data, id);
}

export async function archiveTactic(id: string): Promise<ActionResult<null>> {
  if (!uuid.safeParse(id).success) return fail("notFound");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tactics")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", id)
    .select("id");
  if (error) return fail(dbErrorKey(error));
  if (!data?.length) return fail("forbidden");
  revalidatePath("/tactics");
  return ok(null);
}

export async function createFolder(name: string): Promise<ActionResult<{ id: string }>> {
  const n = z.string().trim().min(1).max(80).safeParse(name);
  if (!n.success) return fail("validation");
  const org = await orgId();
  if (!org) return fail("forbidden");
  const ctx = await getUserContext();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tactic_folders")
    .insert({ organization_id: org, name: n.data, owner_id: ctx.userId })
    .select("id")
    .single();
  if (error || !data) return fail(dbErrorKey(error));
  revalidatePath("/tactics");
  return ok({ id: data.id });
}

/** Attaches a play to a match plan version or a training session. */
export async function attachPlay(
  target: { kind: "plan" | "session"; id: string },
  tacticId: string,
): Promise<ActionResult<null>> {
  if (!uuid.safeParse(target.id).success || !uuid.safeParse(tacticId).success || !["plan", "session"].includes(target.kind)) {
    return fail("validation");
  }
  const supabase = await createClient();
  const { error } = await supabase
    .from("tactic_links")
    .insert(
      target.kind === "plan"
        ? { tactic_id: tacticId, match_plan_id: target.id }
        : { tactic_id: tacticId, training_session_id: target.id },
    );
  if (error) return fail(dbErrorKey(error));
  revalidatePath("/matches", "layout");
  revalidatePath("/training", "layout");
  return ok(null);
}

export async function detachPlay(linkId: string): Promise<ActionResult<null>> {
  if (!uuid.safeParse(linkId).success) return fail("notFound");
  const supabase = await createClient();
  const { data, error } = await supabase.from("tactic_links").delete().eq("id", linkId).select("id");
  if (error) return fail(dbErrorKey(error));
  if (!data?.length) return fail("forbidden");
  revalidatePath("/matches", "layout");
  revalidatePath("/training", "layout");
  return ok(null);
}
