"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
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

/** Creates an athlete on the active team season (head coach or admin; enforced by the RPC). */
export async function createAthlete(input: CreateAthleteInput): Promise<ActionResult<{ id: string }>> {
  const parsed = createAthleteSchema.safeParse(input);
  if (!parsed.success) return fail("validation", fieldErrorsFrom(parsed.error));

  const ctx = await getUserContext();
  if (!ctx.activeTeamSeason) return fail("forbidden");

  const supabase = await createClient();
  const v = parsed.data;
  const { data, error } = await supabase.rpc("create_athlete_with_assignment", {
    p_team_season_id: ctx.activeTeamSeason.id,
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

/** Adds an existing athlete to the active team season roster. */
export async function addExistingToRoster(athleteId: string, rosterRole: string): Promise<ActionResult<null>> {
  const role = z.enum(ROSTER_ROLES).safeParse(rosterRole);
  if (!uuid.safeParse(athleteId).success || !role.success) return fail("validation");
  const ctx = await getUserContext();
  if (!ctx.activeTeamSeason) return fail("forbidden");
  const supabase = await createClient();
  const { data: athlete } = await supabase.from("athletes").select("default_cap_number").eq("id", athleteId).maybeSingle();
  const { error } = await supabase.from("athlete_team_assignments").insert({
    athlete_id: athleteId,
    team_season_id: ctx.activeTeamSeason.id,
    roster_role: role.data,
    cap_number: athlete?.default_cap_number ?? null,
  });
  if (error) return fail(dbErrorKey(error));
  revalidatePath("/athletes");
  return ok(null);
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
