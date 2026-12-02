import { z } from "zod";

export const blockSchema = z.object({
  title: z.string().trim().min(1, { message: "required" }).max(120, { message: "tooLong" }),
  minutes: z.number().int().min(1, { message: "invalid" }).max(180, { message: "invalid" }),
  drill_id: z.string().uuid().nullable(),
  notes: z
    .string()
    .trim()
    .max(2000, { message: "tooLong" })
    .transform((v) => (v === "" ? null : v))
    .nullable(),
});
export const blocksSchema = z.array(blockSchema).max(50);
export type Block = z.input<typeof blockSchema>;

export const templateSchema = z.object({
  name: z.string().trim().min(1, { message: "required" }).max(120, { message: "tooLong" }),
  description: z.string().trim().max(2000, { message: "tooLong" }),
  visibility: z.enum(["private", "organization"]),
  blocks: blocksSchema,
});
export type TemplateInput = z.input<typeof templateSchema>;

export function totalMinutes(blocks: { minutes: number }[]): number {
  return blocks.reduce((sum, b) => sum + (Number.isFinite(b.minutes) ? b.minutes : 0), 0);
}
