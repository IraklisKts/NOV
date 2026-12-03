"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { dbErrorKey, fail, ok, type ActionResult } from "@/lib/action-result";

/** Creates (or replaces) the caller's private feed; the URL is returned once and never stored. */
export async function createCalendarFeed(): Promise<ActionResult<{ url: string }>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_calendar_feed");
  if (error || !data) return fail(dbErrorKey(error));
  const origin = (await headers()).get("origin") ?? process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  revalidatePath("/settings");
  return ok({ url: `${origin}/calendar/${data}.ics` });
}

export async function revokeCalendarFeed(): Promise<ActionResult<null>> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return fail("forbidden");
  const { error } = await supabase.from("calendar_feeds").delete().eq("user_id", auth.user.id);
  if (error) return fail(dbErrorKey(error));
  revalidatePath("/settings");
  return ok(null);
}
