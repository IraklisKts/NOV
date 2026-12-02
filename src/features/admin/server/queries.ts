import "server-only";
import { createClient } from "@/lib/supabase/server";

export async function getStructure(organizationId: string) {
  const supabase = await createClient();
  const [seasons, ageGroups, venues, teams, teamSeasons] = await Promise.all([
    supabase
      .from("seasons")
      .select("id, name, starts_on, ends_on, status")
      .eq("organization_id", organizationId)
      .order("starts_on", { ascending: false }),
    supabase
      .from("age_groups")
      .select("id, code, name_el, name_en, gender_scope, description")
      .eq("organization_id", organizationId)
      .order("sort_order"),
    supabase
      .from("venues")
      .select("id, name, pool_length_m, pool_width_m, is_home")
      .eq("organization_id", organizationId)
      .order("name"),
    supabase
      .from("teams")
      .select("id, name, short_name, gender, age_group:age_groups(name_el, name_en)")
      .eq("organization_id", organizationId)
      .order("name"),
    supabase
      .from("team_seasons")
      .select("id, team:teams(name), season:seasons(name, status), staff:team_staff(id, role, ends_on, user:profiles(full_name))")
      .eq("organization_id", organizationId),
  ]);
  return {
    seasons: seasons.data ?? [],
    ageGroups: ageGroups.data ?? [],
    venues: venues.data ?? [],
    teams: teams.data ?? [],
    teamSeasons: teamSeasons.data ?? [],
  };
}

export async function getMembers(organizationId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("organization_members")
    .select("id, role, status, user_id, user:profiles!organization_members_user_id_fkey(full_name)")
    .eq("organization_id", organizationId)
    .order("created_at");
  return data ?? [];
}

export async function getCompetitionsAdmin(organizationId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("competitions")
    .select(
      "id, name, level, gender, roster_min, roster_max, field_players, periods, period_seconds, overtime_rule, cap_number_min, cap_number_max, goalkeeper_caps, birth_year_from, birth_year_to, rules_notes, season:seasons(name)",
    )
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false });
  return data ?? [];
}

export async function getAuditLog(organizationId: string, limit = 100) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("audit_log")
    .select("id, table_name, record_id, action, actor_id, occurred_at, changed_fields")
    .eq("organization_id", organizationId)
    .order("occurred_at", { ascending: false })
    .limit(limit);
  return data ?? [];
}
