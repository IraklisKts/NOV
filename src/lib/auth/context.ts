import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Enums } from "@/types/database.types";

export const TEAM_SEASON_COOKIE = "nov_ts";

export type StaffRole = Enums<"staff_role">;

export type TeamSeasonAccess = {
  id: string;
  organizationId: string;
  teamId: string;
  teamName: string;
  /** drives gendered Greek wording (Αθλήτριες / Αθλητές) */
  teamGender: Enums<"team_gender">;
  seasonId: string;
  seasonName: string;
  seasonStatus: Enums<"season_status">;
  roles: StaffRole[];
  /** head coach (active) or club admin: roster, athletes, match finalisation */
  canManage: boolean;
  /** head or assistant coach (active) or club admin: sessions, attendance, plan drafts */
  canCoach: boolean;
};

export type UserContext = {
  userId: string;
  fullName: string;
  locale: "el" | "en";
  isSuperAdmin: boolean;
  /** User holds an admin role but this session is not MFA-verified (aal2): must complete /auth/mfa. */
  mfaRequired: boolean;
  mfaVerified: boolean;
  organizations: { id: string; name: string; shortName: string; isAdmin: boolean; settings: Record<string, unknown> }[];
  teamSeasons: TeamSeasonAccess[];
  activeTeamSeason: TeamSeasonAccess | null;
};

/**
 * Loads the signed-in user's identity and access scope once per request.
 * These flags drive the UI only; the database enforces the same rules via RLS.
 */
export const getUserContext = cache(async (): Promise<UserContext> => {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  if (!userId) redirect("/login");

  const today = new Date().toISOString().slice(0, 10);

  const [profileRes, superRes, membershipsRes, teamSeasonsRes, staffRes, mfaSettingRes] = await Promise.all([
    supabase.from("profiles").select("full_name, locale").eq("id", userId).single(),
    supabase.from("platform_admins").select("user_id").eq("user_id", userId).maybeSingle(),
    supabase
      .from("organization_members")
      .select("role, status, organization:organizations(id, name, short_name, settings)")
      .eq("user_id", userId)
      .eq("status", "active"),
    supabase
      .from("team_seasons")
      .select("id, organization_id, team:teams(id, name, gender), season:seasons(id, name, status, starts_on)")
      .order("created_at"),
    supabase.from("team_staff").select("team_season_id, role, ends_on").eq("user_id", userId),
    supabase.from("platform_settings").select("value").eq("key", "require_admin_mfa").maybeSingle(),
  ]);

  // Admin rights count only in an MFA-verified session (aal2), mirroring app.is_org_admin in the database.
  const mfaVerified = claimsData?.claims?.aal === "aal2";
  // Platform switch (platform_settings.require_admin_mfa); OFF during the synthetic-data pilot.
  const mfaSwitchOn = mfaSettingRes.data?.value === true;
  const adminAssuranceOk = !mfaSwitchOn || mfaVerified;
  const hasAdminRole = Boolean(superRes.data) || (membershipsRes.data ?? []).some((m) => m.role === "club_admin");
  const isSuperAdmin = Boolean(superRes.data) && adminAssuranceOk;

  const organizations = (membershipsRes.data ?? [])
    .filter((m) => m.organization)
    .map((m) => ({
      id: m.organization!.id,
      name: m.organization!.name,
      shortName: m.organization!.short_name,
      isAdmin: isSuperAdmin || (m.role === "club_admin" && adminAssuranceOk),
      settings: (m.organization!.settings ?? {}) as Record<string, unknown>,
    }));
  const adminOrgs = new Set(organizations.filter((o) => o.isAdmin).map((o) => o.id));

  const teamSeasons: TeamSeasonAccess[] = (teamSeasonsRes.data ?? [])
    .filter((ts) => ts.team && ts.season)
    .map((ts) => {
      const staff = (staffRes.data ?? []).filter((s) => s.team_season_id === ts.id);
      const activeRoles = staff.filter((s) => !s.ends_on || s.ends_on >= today).map((s) => s.role);
      const archived = ts.season!.status === "archived";
      const isAdmin = isSuperAdmin || adminOrgs.has(ts.organization_id);
      return {
        id: ts.id,
        organizationId: ts.organization_id,
        teamId: ts.team!.id,
        teamName: ts.team!.name,
        teamGender: ts.team!.gender,
        seasonId: ts.season!.id,
        seasonName: ts.season!.name,
        seasonStatus: ts.season!.status,
        roles: staff.map((s) => s.role),
        canManage: isAdmin || (!archived && activeRoles.includes("head_coach")),
        canCoach: isAdmin || (!archived && (activeRoles.includes("head_coach") || activeRoles.includes("assistant_coach"))),
      };
    })
    .sort((a, b) => {
      // Active seasons first, then by season name descending, then team name
      const rank = (s: TeamSeasonAccess) => (s.seasonStatus === "active" ? 0 : s.seasonStatus === "planned" ? 1 : 2);
      return rank(a) - rank(b) || b.seasonName.localeCompare(a.seasonName) || a.teamName.localeCompare(b.teamName, "el");
    });

  const selected = (await cookies()).get(TEAM_SEASON_COOKIE)?.value;
  const activeTeamSeason = teamSeasons.find((ts) => ts.id === selected) ?? teamSeasons[0] ?? null;

  return {
    userId,
    fullName: profileRes.data?.full_name ?? "",
    locale: profileRes.data?.locale === "en" ? "en" : "el",
    isSuperAdmin,
    mfaRequired: hasAdminRole && !adminAssuranceOk,
    mfaVerified,
    organizations,
    teamSeasons,
    activeTeamSeason,
  };
});

/** Like getUserContext, but returns null for signed-out visitors instead of redirecting. */
export const getOptionalUserContext = cache(async (): Promise<UserContext | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return data?.claims?.sub ? getUserContext() : null;
});

export async function requireTeamSeason(): Promise<{ ctx: UserContext; ts: TeamSeasonAccess }> {
  const ctx = await getUserContext();
  if (!ctx.activeTeamSeason) redirect("/dashboard");
  return { ctx, ts: ctx.activeTeamSeason };
}

export function isOrgAdmin(ctx: UserContext, organizationId?: string): boolean {
  if (ctx.isSuperAdmin) return true;
  return ctx.organizations.some((o) => o.isAdmin && (!organizationId || o.id === organizationId));
}
