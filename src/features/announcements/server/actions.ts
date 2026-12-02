"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getUserContext } from "@/lib/auth/context";
import { dbErrorKey, fail, ok, type ActionResult } from "@/lib/action-result";
import { athensToIso } from "@/lib/dates";
import { fieldErrorsFrom } from "@/features/athletes/schemas";
import { announcementSchema, type AnnouncementInput } from "../schemas";

export async function publishAnnouncement(input: AnnouncementInput): Promise<ActionResult<{ id: string }>> {
  const parsed = announcementSchema.safeParse(input);
  if (!parsed.success) return fail("validation", fieldErrorsFrom(parsed.error));
  const ctx = await getUserContext();
  const orgId = ctx.activeTeamSeason?.organizationId ?? ctx.organizations[0]?.id;
  if (!orgId) return fail("forbidden");
  const v = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("publish_announcement", {
    p_organization_id: orgId,
    p_title: v.title,
    p_body: v.body,
    p_pinned: v.pinned,
    p_expires_at: v.expires_on ? athensToIso(v.expires_on, "23:59") : undefined,
    p_team_season_ids: v.team_season_ids,
  });
  if (error || !data) return fail(dbErrorKey(error));
  revalidatePath("/announcements");
  revalidatePath("/dashboard");
  return ok({ id: data });
}

export async function deleteAnnouncement(id: string): Promise<ActionResult<null>> {
  if (!z.string().uuid().safeParse(id).success) return fail("notFound");
  const supabase = await createClient();
  const { data, error } = await supabase.from("announcements").delete().eq("id", id).select("id");
  if (error) return fail(dbErrorKey(error));
  if (!data?.length) return fail("forbidden");
  revalidatePath("/announcements");
  revalidatePath("/dashboard");
  return ok(null);
}
