import { z } from "zod";
import { PHASES } from "./domain/plan";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "invalid");
const time = z.string().regex(/^\d{2}:\d{2}$/, "invalid");
const pct = z.coerce.number().int().min(0).max(100);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, "tooLong")
    .transform((s) => (s === "" ? null : s))
    .nullable()
    .optional()
    .transform((s) => s ?? null);

export const targetSchema = z
  .object({
    age_group_id: z.string().uuid().nullable(),
    title: z.string().trim().min(1, "required").max(120, "tooLong"),
    kind: z.enum(["championship", "tournament", "friendly", "camp", "other"]),
    priority: z.enum(["A", "B", "C"]),
    starts_on: date,
    ends_on: date,
    notes: optionalText(1000),
  })
  .refine((v) => v.ends_on >= v.starts_on, { path: ["ends_on"], message: "endBeforeStart" });
export type TargetInput = z.input<typeof targetSchema>;

export const weekSchema = z
  .object({
    phase: z.enum(PHASES),
    load: z.coerce.number().int().min(1).max(10),
    z1: pct,
    z2: pct,
    z3: pct,
    z4: pct,
    z5: pct,
    swim_long: pct,
    swim_short: pct,
    technique: pct,
    tactics: pct,
    games: pct,
    notes: optionalText(2000),
  })
  .refine((v) => v.z1 + v.z2 + v.z3 + v.z4 + v.z5 === 100, { path: ["z1"], message: "sumNot100" })
  .refine((v) => v.swim_long + v.swim_short + v.technique + v.tactics + v.games === 100, {
    path: ["swim_long"],
    message: "sumNot100",
  });
export type WeekInput = z.input<typeof weekSchema>;

const weekday = z.coerce.number().int().min(1).max(6);
export const createSessionsSchema = z.object({
  week_start: date,
  am_days: z.array(weekday).max(6),
  joint_days: z.array(weekday).max(6),
  am_time: time,
  pm_time: time,
});
export type CreateSessionsInput = z.input<typeof createSessionsSchema>;

export const groupSchema = z.object({
  kind: z.enum(["level", "swim"]),
  name: z.string().trim().min(1, "required").max(60, "tooLong"),
  notes: optionalText(500),
});
export type GroupInput = z.input<typeof groupSchema>;
