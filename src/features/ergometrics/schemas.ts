import { z } from "zod";

export const UNITS = ["s", "m", "cm", "km_h", "reps", "kg", "points"] as const;
export const CATEGORIES = ["swimming", "water_specific", "strength_power", "endurance", "other"] as const;

export const ergoSessionSchema = z.object({
  test_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { message: "invalid" }),
  title: z.string().trim().max(120, { message: "tooLong" }),
  notes: z.string().trim().max(2000, { message: "tooLong" }),
  test_ids: z.array(z.string().uuid()).min(1, { message: "chooseTest" }).max(30),
});
export type ErgoSessionInput = z.input<typeof ergoSessionSchema>;

export const ergoResultSchema = z.object({
  session_id: z.string().uuid(),
  test_id: z.string().uuid(),
  athlete_id: z.string().uuid(),
  value: z.number().min(0).max(99999).nullable(),
});

export const ergoTestSchema = z.object({
  name_el: z.string().trim().min(1, { message: "required" }).max(120, { message: "tooLong" }),
  name_en: z.string().trim().min(1, { message: "required" }).max(120, { message: "tooLong" }),
  category: z.enum(CATEGORIES),
  unit: z.enum(UNITS),
  better: z.enum(["lower", "higher"]),
  decimals: z.number().int().min(0).max(3),
  protocol: z.string().trim().max(2000, { message: "tooLong" }),
});
export type ErgoTestInput = z.input<typeof ergoTestSchema>;
