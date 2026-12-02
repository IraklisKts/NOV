"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getUserContext } from "@/lib/auth/context";
import { dbErrorKey, fail, ok, type ActionResult } from "@/lib/action-result";
import { fieldErrorsFrom } from "@/features/athletes/schemas";
import { drillFormSchema, splitCommas, splitLines, type DrillFormInput } from "../schemas";

const uuid = z.string().uuid();

export async function saveDrill(id: string | null, input: DrillFormInput): Promise<ActionResult<{ id: string }>> {
  if (id && !uuid.safeParse(id).success) return fail("notFound");
  const parsed = drillFormSchema.safeParse(input);
  if (!parsed.success) return fail("validation", fieldErrorsFrom(parsed.error));
  const ctx = await getUserContext();
  const orgId = ctx.activeTeamSeason?.organizationId ?? ctx.organizations[0]?.id;
  if (!orgId) return fail("forbidden");
  const v = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_drill", {
    // null = create (generated types mark the uuid as required)
    p_id: (id ?? null) as unknown as string,
    p_organization_id: orgId,
    p_drill: {
      name: v.name,
      description: v.description,
      objective: v.objective,
      difficulty: v.difficulty,
      duration_minutes: v.duration_minutes,
      min_athletes: v.min_athletes,
      max_athletes: v.max_athletes,
      equipment: splitCommas(v.equipment).slice(0, 30),
      instructions: splitLines(v.instructions).slice(0, 30),
      video_urls: splitLines(v.video_urls).slice(0, 10),
      coaching_notes: v.coaching_notes,
      visibility: v.visibility,
    },
    p_category_ids: v.category_ids,
  });
  if (error || !data) return fail(dbErrorKey(error));
  revalidatePath("/drills");
  revalidatePath(`/drills/${data}`);
  return ok({ id: data });
}

export async function toggleFavorite(drillId: string, favorite: boolean): Promise<ActionResult<null>> {
  if (!uuid.safeParse(drillId).success) return fail("notFound");
  const ctx = await getUserContext();
  const supabase = await createClient();
  const { error } = favorite
    ? await supabase.from("drill_favorites").upsert({ user_id: ctx.userId, drill_id: drillId })
    : await supabase.from("drill_favorites").delete().eq("user_id", ctx.userId).eq("drill_id", drillId);
  if (error) return fail(dbErrorKey(error));
  revalidatePath("/drills");
  return ok(null);
}

export async function archiveDrill(drillId: string): Promise<ActionResult<null>> {
  if (!uuid.safeParse(drillId).success) return fail("notFound");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("drills")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", drillId)
    .select("id");
  if (error) return fail(dbErrorKey(error));
  if (!data?.length) return fail("forbidden");
  revalidatePath("/drills");
  return ok(null);
}
