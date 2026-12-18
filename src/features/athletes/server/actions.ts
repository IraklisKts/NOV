"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { athensToday } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import { getUserContext } from "@/lib/auth/context";
import { dbErrorKey, fail, ok, type ActionResult } from "@/lib/action-result";
import {
  athleteSchema,
  createAthleteSchema,
  fieldErrorsFrom,
  ROSTER_ROLES,
  type AthleteInput,
  type CreateAthleteInput,
} from "../schemas";

const uuid = z.string().uuid();

/** Creates an athlete on the chosen team season (head coach or admin; enforced by the RPC). */
export async function createAthlete(input: CreateAthleteInput): Promise<ActionResult<{ id: string }>> {
  const parsed = createAthleteSchema.safeParse(input);
  if (!parsed.success) return fail("validation", fieldErrorsFrom(parsed.error));

  const ctx = await getUserContext();
  const v = parsed.data;
  if (!ctx.teamSeasons.some((ts) => ts.id === v.team_season_id && ts.canManage)) return fail("forbidden");

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_athlete_with_assignment", {
    p_team_season_id: v.team_season_id,
    p_first_name: v.first_name,
    p_last_name: v.last_name,
    p_date_of_birth: v.date_of_birth,
    p_position: v.position,
    p_default_cap_number: v.default_cap_number ?? undefined,
    p_status: v.status,
    p_roster_role: v.roster_role,
  });
  if (error || !data) return fail(dbErrorKey(error));
  revalidatePath("/athletes");
  revalidatePath("/dashboard");
  return ok({ id: data });
}

export async function updateAthlete(id: string, input: AthleteInput): Promise<ActionResult<null>> {
  if (!uuid.safeParse(id).success) return fail("notFound");
  const parsed = athleteSchema.safeParse(input);
  if (!parsed.success) return fail("validation", fieldErrorsFrom(parsed.error));

  const supabase = await createClient();
  const { data, error } = await supabase.from("athletes").update(parsed.data).eq("id", id).select("id");
  if (error) return fail(dbErrorKey(error));
  if (!data?.length) return fail("forbidden"); // RLS filtered the row out
  revalidatePath(`/athletes/${id}`);
  revalidatePath("/athletes");
  return ok(null);
}

/** Archive / restore. The database allows this for club admins only. */
export async function setAthleteArchived(id: string, archived: boolean): Promise<ActionResult<null>> {
  if (!uuid.safeParse(id).success) return fail("notFound");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("athletes")
    .update({ archived_at: archived ? new Date().toISOString() : null })
    .eq("id", id)
    .select("id");
  if (error) return fail(dbErrorKey(error));
  if (!data?.length) return fail("forbidden");
  revalidatePath(`/athletes/${id}`);
  revalidatePath("/athletes");
  return ok(null);
}

/** Adds an existing athlete to a team season roster (the active one unless given). */
export async function addExistingToRoster(
  athleteId: string,
  rosterRole: string,
  teamSeasonId?: string,
): Promise<ActionResult<null>> {
  const role = z.enum(ROSTER_ROLES).safeParse(rosterRole);
  if (!uuid.safeParse(athleteId).success || !role.success) return fail("validation");
  if (teamSeasonId !== undefined && !uuid.safeParse(teamSeasonId).success) return fail("validation");
  const ctx = await getUserContext();
  const target = teamSeasonId ? ctx.teamSeasons.find((ts) => ts.id === teamSeasonId) : ctx.activeTeamSeason;
  if (!target?.canManage) return fail("forbidden");
  const supabase = await createClient();
  const { data: athlete } = await supabase.from("athletes").select("default_cap_number").eq("id", athleteId).maybeSingle();
  const { error } = await supabase.from("athlete_team_assignments").insert({
    athlete_id: athleteId,
    team_season_id: target.id,
    roster_role: role.data,
    cap_number: athlete?.default_cap_number ?? null,
  });
  if (error) return fail(dbErrorKey(error));
  revalidatePath("/athletes");
  revalidatePath(`/athletes/${athleteId}`);
  return ok(null);
}

/** Adds several existing athletes to a team season; they stay in their other teams. */
export async function addAthletesToTeam(
  teamSeasonId: string,
  athleteIds: string[],
  rosterRole: string,
): Promise<ActionResult<{ added: number }>> {
  const role = z.enum(ROSTER_ROLES).safeParse(rosterRole);
  const ids = z.array(uuid).min(1).max(100).safeParse(athleteIds);
  if (!uuid.safeParse(teamSeasonId).success || !role.success || !ids.success) return fail("validation");
  const ctx = await getUserContext();
  if (!ctx.teamSeasons.find((ts) => ts.id === teamSeasonId)?.canManage) return fail("forbidden");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("add_athletes_to_team_season", {
    p_team_season_id: teamSeasonId,
    p_athlete_ids: ids.data,
    p_role: role.data,
  });
  if (error) return fail(dbErrorKey(error));
  revalidatePath("/athletes", "layout");
  return ok({ added: data ?? 0 });
}

/**
 * Moves athletes to another team season in one step: their given assignments end
 * yesterday and new ones start today (same role and cap); all or nothing.
 */
export async function moveAthletesToTeam(
  assignmentIds: string[],
  targetTeamSeasonId: string,
): Promise<ActionResult<{ moved: number }>> {
  const ids = z.array(uuid).min(1).max(100).safeParse(assignmentIds);
  if (!uuid.safeParse(targetTeamSeasonId).success || !ids.success) return fail("validation");
  const ctx = await getUserContext();
  if (!ctx.teamSeasons.find((ts) => ts.id === targetTeamSeasonId)?.canManage) return fail("forbidden");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("move_athletes", {
    p_assignment_ids: ids.data,
    p_target_team_season_id: targetTeamSeasonId,
    p_on: athensToday(),
  });
  if (error) return fail(dbErrorKey(error));
  revalidatePath("/athletes", "layout");
  return ok({ moved: data ?? 0 });
}

/** Ends an athlete's current assignment today (history is kept). */
export async function endAssignment(assignmentId: string): Promise<ActionResult<null>> {
  if (!uuid.safeParse(assignmentId).success) return fail("notFound");
  const supabase = await createClient();
  const today = new Date().toISOString().slice(0, 10);
  const { data, error } = await supabase
    .from("athlete_team_assignments")
    .update({ ends_on: today })
    .eq("id", assignmentId)
    .is("ends_on", null)
    .select("id, athlete_id");
  if (error) return fail(dbErrorKey(error));
  if (!data?.length) return fail("forbidden");
  revalidatePath("/athletes");
  revalidatePath(`/athletes/${data[0].athlete_id}`);
  return ok(null);
}

const importRowSchema = z.object({
  first_name: z.string().trim().min(1).max(80),
  last_name: z.string().trim().min(1).max(80),
  date_of_birth: z.iso.date(),
  position: z.enum(["goalkeeper", "centre_forward", "centre_back", "driver", "wing", "utility"]),
  cap_number: z.number().int().min(1).max(99).nullable(),
  status: z.enum(["active", "injured", "inactive", "left_club"]),
  roster_role: z.enum(ROSTER_ROLES),
});

/** Imports already-validated CSV rows into the active team season (club admins only; all-or-nothing). */
export async function importAthletes(
  rows: unknown,
  fileName: string,
): Promise<ActionResult<{ created: number; linked: number; skipped: number }>> {
  const parsed = z.array(importRowSchema).min(1).max(500).safeParse(rows);
  if (!parsed.success) return fail("validation");
  const ctx = await getUserContext();
  if (!ctx.activeTeamSeason) return fail("forbidden");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("import_athletes", {
    p_team_season_id: ctx.activeTeamSeason.id,
    p_rows: parsed.data,
    p_file_name: fileName.slice(0, 200),
  });
  if (error || !data) return fail(dbErrorKey(error));
  revalidatePath("/athletes");
  revalidatePath("/dashboard");
  return ok(data as { created: number; linked: number; skipped: number });
}
