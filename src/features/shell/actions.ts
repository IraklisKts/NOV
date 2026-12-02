"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getUserContext, TEAM_SEASON_COOKIE } from "@/lib/auth/context";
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
