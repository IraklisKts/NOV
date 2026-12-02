"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getUserContext } from "@/lib/auth/context";
import { dbErrorKey, fail, ok, type ActionResult } from "@/lib/action-result";
import { athensToIso } from "@/lib/dates";
import { fieldErrorsFrom } from "@/features/athletes/schemas";
import type { PlanIssue } from "../domain/match-plan";
import {
  matchSchema,
  opponentSchema,
  planSchema,
  resultSchema,
  type MatchInput,
  type OpponentInput,
  type PlanInput,
  type ResultInput,
} from "../schemas";

const uuid = z.string().uuid();

function revalidateMatches(id?: string) {
  revalidatePath("/matches");
  revalidatePath("/dashboard");
  if (id) {
    revalidatePath(`/matches/${id}`);
    revalidatePath(`/matches/${id}/prepare`);
  }
}

function toRow(v: z.output<typeof matchSchema>) {
  return {
    opponent_id: v.opponent_id,
    competition_id: v.competition_id,
    round_label: v.round_label,
    starts_at: athensToIso(v.date, v.time),
    is_home: v.is_home,
    venue_id: v.venue_id,
    venue_text: v.venue_text,
    notes: v.notes,
  };
}

export async function createMatch(input: MatchInput): Promise<ActionResult<{ id: string }>> {
  const parsed = matchSchema.safeParse(input);
  if (!parsed.success) return fail("validation", fieldErrorsFrom(parsed.error));
  const ctx = await getUserContext();
  const ts = ctx.activeTeamSeason;
  if (!ts?.canManage) return fail("forbidden");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("matches")
    .insert({ ...toRow(parsed.data), team_season_id: ts.id })
    .select("id")
    .single();
  if (error || !data) return fail(dbErrorKey(error));
  revalidateMatches();
  return ok({ id: data.id });
}

export async function updateMatch(id: string, input: MatchInput): Promise<ActionResult<null>> {
  if (!uuid.safeParse(id).success) return fail("notFound");
  const parsed = matchSchema.safeParse(input);
  if (!parsed.success) return fail("validation", fieldErrorsFrom(parsed.error));
  const supabase = await createClient();
  const { data, error } = await supabase.from("matches").update(toRow(parsed.data)).eq("id", id).select("id");
  if (error) return fail(dbErrorKey(error));
  if (!data?.length) return fail("forbidden");
  revalidateMatches(id);
  return ok(null);
}

export async function saveResult(id: string, input: ResultInput): Promise<ActionResult<null>> {
  if (!uuid.safeParse(id).success) return fail("notFound");
  const parsed = resultSchema.safeParse(input);
  if (!parsed.success) return fail("validation", fieldErrorsFrom(parsed.error));
  const supabase = await createClient();
  const { data, error } = await supabase.from("matches").update(parsed.data).eq("id", id).select("id");
  if (error) return fail(dbErrorKey(error));
  if (!data?.length) return fail("forbidden");
  revalidateMatches(id);
  return ok(null);
}

export async function createOpponent(input: OpponentInput): Promise<ActionResult<{ id: string; label: string }>> {
  const parsed = opponentSchema.safeParse(input);
  if (!parsed.success) return fail("validation", fieldErrorsFrom(parsed.error));
  const ctx = await getUserContext();
  const ts = ctx.activeTeamSeason;
  if (!ts) return fail("forbidden");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("opponents")
    .insert({ ...parsed.data, organization_id: ts.organizationId })
    .select("id, club_name, team_name")
    .single();
  if (error || !data) return fail(dbErrorKey(error));
  return ok({ id: data.id, label: data.team_name ? `${data.club_name} — ${data.team_name}` : data.club_name });
}

export async function saveMatchPlan(input: PlanInput): Promise<ActionResult<{ planId: string }>> {
  const parsed = planSchema.safeParse(input);
  if (!parsed.success) return fail("validation");
  const v = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_match_plan", {
    p_match_id: v.match_id,
    p_pre_match_notes: v.pre_match_notes ?? "",
    p_opponent_notes: v.opponent_notes ?? "",
    p_players: v.players,
  });
  if (error || !data) return fail(dbErrorKey(error));
  revalidateMatches(v.match_id);
  return ok({ planId: data });
}

export async function finalizeMatchPlan(
  matchId: string,
  planId: string,
): Promise<ActionResult<{ finalized: boolean; errors: PlanIssue[]; warnings: PlanIssue[] }>> {
  if (!uuid.safeParse(planId).success) return fail("notFound");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("finalize_match_plan", { p_plan_id: planId });
  if (error || !data) return fail(dbErrorKey(error));
  const result = data as { finalized: boolean; errors: PlanIssue[]; warnings: PlanIssue[] };
  revalidateMatches(matchId);
  return ok(result);
}

export async function reopenMatchPlan(matchId: string, planId: string): Promise<ActionResult<null>> {
  if (!uuid.safeParse(planId).success) return fail("notFound");
  const supabase = await createClient();
  const { error } = await supabase.rpc("reopen_match_plan", { p_plan_id: planId });
  if (error) return fail(dbErrorKey(error));
  revalidateMatches(matchId);
  return ok(null);
}

/** Saves one specific plan version (draft). */
export async function saveMatchPlanVersion(input: {
  plan_id: string;
  name: string;
  pre_match_notes: string;
  opponent_notes: string;
  players: PlanInput["players"];
}): Promise<ActionResult<{ planId: string }>> {
  const parsed = z
    .object({
      plan_id: z.string().uuid(),
      name: z.string().trim().max(80),
      pre_match_notes: z.string().max(10000),
      opponent_notes: z.string().max(10000),
      players: planSchema.shape.players,
    })
    .safeParse(input);
  if (!parsed.success) return fail("validation");
  const v = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_match_plan_version", {
    p_plan_id: v.plan_id,
    p_name: v.name,
    p_pre_match_notes: v.pre_match_notes,
    p_opponent_notes: v.opponent_notes,
    p_players: v.players,
  });
  if (error || !data) return fail(dbErrorKey(error));
  revalidatePath("/matches", "layout");
  return ok({ planId: data });
}

/** Creates a new version, copying `fromPlanId` when given. */
export async function createMatchPlanVersion(
  matchId: string,
  fromPlanId: string | null,
): Promise<ActionResult<{ planId: string }>> {
  if (!uuid.safeParse(matchId).success || (fromPlanId && !uuid.safeParse(fromPlanId).success)) return fail("validation");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_match_plan_version", {
    p_match_id: matchId,
    p_from_plan_id: fromPlanId ?? undefined,
  });
  if (error || !data) return fail(dbErrorKey(error));
  revalidatePath("/matches", "layout");
  return ok({ planId: data });
}
