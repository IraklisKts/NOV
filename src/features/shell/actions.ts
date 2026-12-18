"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getUserContext, isOrgAdmin, TEAM_SEASON_COOKIE } from "@/lib/auth/context";
import { MAX_NOTICE_DAYS, MIN_NOTICE_DAYS } from "@/features/competitions/domain/phases";
import { LOCALE_COOKIE, locales } from "@/i18n/config";

const cookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 60 * 60 * 24 * 365,
};

export async function selectTeamSeason(formData: FormData) {
  const id = z.string().uuid().safeParse(formData.get("teamSeasonId"));
  if (!id.success) return;
  const ctx = await getUserContext();
  // Only allow selecting a team season the user can actually see.
  if (!ctx.teamSeasons.some((ts) => ts.id === id.data)) return;
  (await cookies()).set(TEAM_SEASON_COOKIE, id.data, cookieOptions);
  revalidatePath("/", "layout");
}

export async function setLocale(formData: FormData) {
  const locale = z.enum(locales).safeParse(formData.get("locale"));
  if (!locale.success) return;
  (await cookies()).set(LOCALE_COOKIE, locale.data, cookieOptions);
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (data?.claims?.sub) {
    await supabase.from("profiles").update({ locale: locale.data }).eq("id", data.claims.sub);
  }
  revalidatePath("/", "layout");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  (await cookies()).delete(TEAM_SEASON_COOKIE);
  redirect("/login");
}

/** The signed-in user's own display name (RLS: "update own profile"). */
export async function updateFullName(
  _: { ok: boolean; error?: string } | undefined,
  formData: FormData,
): Promise<{ ok: boolean; error?: string }> {
  const name = z.string().trim().min(2).max(120).safeParse(formData.get("fullName"));
  if (!name.success) return { ok: false, error: "validation" };
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return { ok: false, error: "forbidden" };
  const { error } = await supabase.from("profiles").update({ full_name: name.data }).eq("id", userId);
  if (error) return { ok: false, error: "unexpected" };
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Club setting: days before a competition phase when the home-page reminder appears (club admins). */
export async function updateCompetitionNoticeDays(
  _: { ok: boolean; error?: string } | undefined,
  formData: FormData,
): Promise<{ ok: boolean; error?: string }> {
  const days = z.coerce.number().int().min(MIN_NOTICE_DAYS).max(MAX_NOTICE_DAYS).safeParse(formData.get("days"));
  if (!days.success) return { ok: false, error: "validation" };
  const ctx = await getUserContext();
  const orgId = ctx.activeTeamSeason?.organizationId ?? ctx.organizations[0]?.id;
  if (!orgId || !isOrgAdmin(ctx, orgId)) return { ok: false, error: "forbidden" };
  const supabase = await createClient();
  const { data: org, error: readError } = await supabase.from("organizations").select("settings").eq("id", orgId).single();
  if (readError) return { ok: false, error: "unexpected" };
  const settings = { ...((org.settings as Record<string, unknown>) ?? {}), competition_notice_days: days.data };
  const { data, error } = await supabase.from("organizations").update({ settings }).eq("id", orgId).select("id");
  if (error) return { ok: false, error: "unexpected" };
  if (!data?.length) return { ok: false, error: "forbidden" };
  revalidatePath("/", "layout");
  return { ok: true };
}
