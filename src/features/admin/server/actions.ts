"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getUserContext, isOrgAdmin } from "@/lib/auth/context";
import { dbErrorKey, type ActionResult } from "@/lib/action-result";

export type FormState = ActionResult<null> | undefined;

const text = (max: number) => z.string().trim().min(1, { message: "required" }).max(max, { message: "tooLong" });
const optText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { message: "tooLong" })
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional();
const optInt = (min: number, max: number) =>
  z.preprocess((v) => (v === "" || v == null ? null : Number(v)), z.number().int().min(min).max(max).nullable());
const reqInt = (min: number, max: number) =>
  z.preprocess((v) => (v === "" ? undefined : Number(v)), z.number().int().min(min).max(max));

/** Resolves the organisation the current user administers (pilot: one organisation). */
async function adminOrg(): Promise<string | null> {
  const ctx = await getUserContext();
  const org = ctx.organizations.find((o) => o.isAdmin);
  return org && isOrgAdmin(ctx, org.id) ? org.id : null;
}

function fromForm(formData: FormData) {
  return Object.fromEntries(
    Array.from(formData.keys()).map((k) => [k, formData.getAll(k).length > 1 ? formData.getAll(k) : formData.get(k)]),
  );
}

function invalid(error: z.ZodError): FormState {
  const fieldErrors: Record<string, string[]> = {};
  for (const i of error.issues) (fieldErrors[String(i.path[0])] ??= []).push(i.message);
  return { ok: false, error: "validation", fieldErrors };
}

async function insert(table: string, row: Record<string, unknown>, path = "/admin"): Promise<FormState> {
  const supabase = await createClient();
  // Table names are fixed by the callers below, never user input.
  const { error } = await supabase.from(table as "seasons").insert(row as never);
  if (error) return { ok: false, error: dbErrorKey(error) };
  revalidatePath(path, "layout");
  return { ok: true, data: null };
}

export async function createSeason(_: FormState, formData: FormData): Promise<FormState> {
  const org = await adminOrg();
  if (!org) return { ok: false, error: "forbidden" };
  const p = z
    .object({ name: text(40), starts_on: z.iso.date(), ends_on: z.iso.date(), status: z.enum(["planned", "active", "archived"]) })
    .refine((v) => v.ends_on > v.starts_on, { path: ["ends_on"], message: "endBeforeStart" })
    .safeParse(fromForm(formData));
  if (!p.success) return invalid(p.error);
  return insert("seasons", { ...p.data, organization_id: org });
}

export async function setSeasonStatus(_: FormState, formData: FormData): Promise<FormState> {
  const org = await adminOrg();
  if (!org) return { ok: false, error: "forbidden" };
  const p = z.object({ id: z.string().uuid(), status: z.enum(["planned", "active", "archived"]) }).safeParse(fromForm(formData));
  if (!p.success) return invalid(p.error);
  const supabase = await createClient();
  const { error } = await supabase.from("seasons").update({ status: p.data.status }).eq("id", p.data.id);
  if (error) return { ok: false, error: dbErrorKey(error) };
  revalidatePath("/", "layout");
  return { ok: true, data: null };
}

export async function createAgeGroup(_: FormState, formData: FormData): Promise<FormState> {
  const org = await adminOrg();
  if (!org) return { ok: false, error: "forbidden" };
  const p = z
    .object({
      code: z
        .string()
        .trim()
        .toUpperCase()
        .regex(/^[A-Z0-9_]{1,30}$/, { message: "invalid" }),
      name_el: text(80),
      name_en: text(80),
      gender_scope: z.enum(["female", "male", "mixed"]),
      description: optText(200),
    })
    .safeParse(fromForm(formData));
  if (!p.success) return invalid(p.error);
  return insert("age_groups", { ...p.data, organization_id: org });
}

export async function createVenue(_: FormState, formData: FormData): Promise<FormState> {
  const org = await adminOrg();
  if (!org) return { ok: false, error: "forbidden" };
  const p = z
    .object({
      name: text(120),
      address: optText(200),
      pool_length_m: optInt(10, 50),
      pool_width_m: optInt(5, 30),
      is_home: z.preprocess((v) => v === "on" || v === "true", z.boolean()),
    })
    .safeParse(fromForm(formData));
  if (!p.success) return invalid(p.error);
  return insert("venues", { ...p.data, organization_id: org });
}

export async function createTeam(_: FormState, formData: FormData): Promise<FormState> {
  const org = await adminOrg();
  if (!org) return { ok: false, error: "forbidden" };
  const p = z
    .object({
      name: text(80),
      short_name: text(20),
      gender: z.enum(["female", "male", "mixed"]),
      age_group_id: z.string().uuid({ message: "required" }),
    })
    .safeParse(fromForm(formData));
  if (!p.success) return invalid(p.error);
  const supabase = await createClient();
  const { data: dept } = await supabase
    .from("departments")
    .select("id")
    .eq("organization_id", org)
    .eq("sport", "water_polo")
    .maybeSingle();
  if (!dept) return { ok: false, error: "notFound" };
  return insert("teams", { ...p.data, organization_id: org, department_id: dept.id });
}

export async function addTeamSeason(_: FormState, formData: FormData): Promise<FormState> {
  const org = await adminOrg();
  if (!org) return { ok: false, error: "forbidden" };
  const p = z
    .object({
      team_id: z.string().uuid({ message: "required" }),
      season_id: z.string().uuid({ message: "required" }),
      default_venue_id: z.string().uuid().nullable().catch(null),
    })
    .safeParse(fromForm(formData));
  if (!p.success) return invalid(p.error);
  return insert("team_seasons", p.data);
}

export async function assignStaff(_: FormState, formData: FormData): Promise<FormState> {
  const org = await adminOrg();
  if (!org) return { ok: false, error: "forbidden" };
  const p = z
    .object({
      team_season_id: z.string().uuid({ message: "required" }),
      user_id: z.string().uuid({ message: "required" }),
      role: z.enum(["head_coach", "assistant_coach", "analyst"]),
    })
    .safeParse(fromForm(formData));
  if (!p.success) return invalid(p.error);
  return insert("team_staff", p.data);
}

export async function endStaffAssignment(_: FormState, formData: FormData): Promise<FormState> {
  const org = await adminOrg();
  if (!org) return { ok: false, error: "forbidden" };
  const id = z.string().uuid().safeParse(formData.get("id"));
  if (!id.success) return { ok: false, error: "validation" };
  const supabase = await createClient();
  const { error } = await supabase
    .from("team_staff")
    .update({ ends_on: new Date().toISOString().slice(0, 10) })
    .eq("id", id.data);
  if (error) return { ok: false, error: dbErrorKey(error) };
  revalidatePath("/", "layout");
  return { ok: true, data: null };
}

/**
 * Invites a user by email (no public sign-up). Uses the service-role key, so
 * the admin check above is mandatory. The membership row is then written with
 * the admin's own session (RLS applies) and logged in the audit log.
 */
export async function inviteMember(_: FormState, formData: FormData): Promise<FormState> {
  const org = await adminOrg();
  if (!org) return { ok: false, error: "forbidden" };
  const p = z
    .object({
      email: z.string().trim().toLowerCase().email({ message: "invalid" }),
      full_name: text(200),
      role: z.enum(["club_admin", "member"]),
    })
    .safeParse(fromForm(formData));
  if (!p.success) return invalid(p.error);

  const origin = (await headers()).get("origin") ?? process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.inviteUserByEmail(p.data.email, {
    data: { full_name: p.data.full_name, locale: "el" },
    redirectTo: `${origin}/auth/confirm`,
  });
  if (error || !data.user) return { ok: false, error: error?.status === 422 ? "duplicate" : "unexpected" };

  const supabase = await createClient();
  const ctx = await getUserContext();
  const { error: mErr } = await supabase
    .from("organization_members")
    .insert({ organization_id: org, user_id: data.user.id, role: p.data.role, status: "active", invited_by: ctx.userId });
  if (mErr) return { ok: false, error: dbErrorKey(mErr) };
  revalidatePath("/admin", "layout");
  return { ok: true, data: null };
}

export async function createCompetition(_: FormState, formData: FormData): Promise<FormState> {
  const ctx = await getUserContext();
  const org = ctx.organizations.find((o) => o.isAdmin)?.id ?? ctx.activeTeamSeason?.organizationId;
  if (!org) return { ok: false, error: "forbidden" };
  const p = z
    .object({
      season_id: z.string().uuid({ message: "required" }),
      name: text(120),
      level: z.enum(["domestic_league", "domestic_cup", "european", "friendly", "youth", "tournament"]),
      gender: z.enum(["female", "male", "mixed"]),
      birth_year_from: optInt(1950, 2100),
      birth_year_to: optInt(1950, 2100),
      roster_min: reqInt(7, 30),
      roster_max: reqInt(7, 30),
      field_players: reqInt(3, 6),
      periods: reqInt(1, 8),
      period_minutes: reqInt(1, 30),
      overtime_rule: z.enum(["none", "extra_periods", "penalty_shootout", "extra_periods_then_shootout"]),
      overtime_periods: optInt(1, 4),
      overtime_minutes: optInt(1, 15),
      shootout_shooters: optInt(1, 10),
      timeouts_per_team: optInt(0, 5),
      cap_number_min: reqInt(1, 99),
      cap_number_max: reqInt(1, 99),
      goalkeeper_caps: z
        .string()
        .trim()
        .regex(/^(\d{1,2}(\s*,\s*\d{1,2})*)?$/, { message: "invalid" })
        .transform((v) => (v ? v.split(",").map((x) => Number(x.trim())) : [])),
      rules_notes: optText(2000),
    })
    .safeParse(fromForm(formData));
  if (!p.success) return invalid(p.error);
  const { period_minutes, overtime_minutes, ...rest } = p.data;
  const needsExtra = rest.overtime_rule === "extra_periods" || rest.overtime_rule === "extra_periods_then_shootout";
  const needsShootout = rest.overtime_rule === "penalty_shootout" || rest.overtime_rule === "extra_periods_then_shootout";
  return insert(
    "competitions",
    {
      ...rest,
      organization_id: org,
      period_seconds: period_minutes * 60,
      overtime_periods: needsExtra ? rest.overtime_periods : null,
      overtime_period_seconds: needsExtra && overtime_minutes ? overtime_minutes * 60 : null,
      shootout_shooters: needsShootout ? rest.shootout_shooters : null,
    },
    "/admin/competitions",
  );
}

/** Creates the team's next team season, optionally copying current staff and roster. */
export async function rolloverTeamSeason(_: FormState, formData: FormData): Promise<FormState> {
  const org = await adminOrg();
  if (!org) return { ok: false, error: "forbidden" };
  const p = z
    .object({ team_season_id: z.string().uuid(), season_id: z.string().uuid({ message: "required" }) })
    .safeParse({ team_season_id: formData.get("team_season_id"), season_id: formData.get("season_id") });
  if (!p.success) return invalid(p.error);
  const supabase = await createClient();
  const { error } = await supabase.rpc("rollover_team_season", {
    p_from_team_season_id: p.data.team_season_id,
    p_to_season_id: p.data.season_id,
    p_copy_staff: formData.get("copy_staff") === "on",
    p_copy_roster: formData.get("copy_roster") === "on",
  });
  if (error) return { ok: false, error: dbErrorKey(error) };
  revalidatePath("/", "layout");
  return { ok: true, data: null };
}
