import { z } from "zod";

const optText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { message: "tooLong" })
    .transform((v) => (v === "" ? null : v))
    .nullable();
const optInt = (min: number, max: number) =>
  z.number().int().min(min, { message: "invalid" }).max(max, { message: "invalid" }).nullable();

/** Form shape: lists are edited as text (lines / commas) and split on save. */
export const drillFormSchema = z
  .object({
    name: z.string().trim().min(1, { message: "required" }).max(160, { message: "tooLong" }),
    description: optText(5000),
    objective: optText(2000),
    difficulty: z.number().int().min(1).max(5),
    duration_minutes: optInt(1, 180),
    min_athletes: optInt(1, 40),
    max_athletes: optInt(1, 40),
    equipment: z.string().max(1000),
    instructions: z.string().max(10000),
    video_urls: z
      .string()
      .max(5000)
      .refine((v) => splitLines(v).every((u) => /^https:\/\/\S{4,}$/.test(u) && u.length <= 500), { message: "invalid" }),
    coaching_notes: optText(5000),
    visibility: z.enum(["private", "organization"]),
    category_ids: z.array(z.string().uuid()).max(20),
  })
  .refine((v) => v.min_athletes == null || v.max_athletes == null || v.max_athletes >= v.min_athletes, {
    path: ["max_athletes"],
    message: "invalid",
  });
export type DrillFormInput = z.input<typeof drillFormSchema>;

export function splitLines(v: string): string[] {
  return v
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
}
export function splitCommas(v: string): string[] {
  return v
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}
