import { z } from "zod";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { message: "tooLong" })
    .transform((v) => (v === "" ? null : v))
    .nullable();

export const MATCH_STATUSES = ["scheduled", "live", "finished", "postponed", "cancelled"] as const;

export const matchSchema = z.object({
  opponent_id: z.string().uuid({ message: "required" }),
  competition_id: z.string().uuid({ message: "required" }),
  round_label: optionalText(60),
  date: z.iso.date({ message: "required" }),
  time: z.string().regex(/^\d{2}:\d{2}$/, { message: "invalid" }),
  is_home: z.boolean(),
  venue_id: z.string().uuid().nullable(),
  venue_text: optionalText(160),
  notes: optionalText(5000),
});
export type MatchInput = z.input<typeof matchSchema>;

export const resultSchema = z
  .object({
    status: z.enum(MATCH_STATUSES),
    own_score: z.number().int().min(0).max(99).nullable(),
    opponent_score: z.number().int().min(0).max(99).nullable(),
  })
  .refine((v) => (v.own_score == null) === (v.opponent_score == null), { path: ["opponent_score"], message: "required" })
  .refine((v) => v.own_score == null || v.status === "finished" || v.status === "live", { path: ["status"], message: "invalid" });
export type ResultInput = z.infer<typeof resultSchema>;

export const opponentSchema = z.object({
  club_name: z.string().trim().min(1, { message: "required" }).max(120),
  team_name: optionalText(120),
  city: optionalText(80),
});
export type OpponentInput = z.input<typeof opponentSchema>;

export const planSchema = z.object({
  match_id: z.string().uuid(),
  pre_match_notes: optionalText(10000),
  opponent_notes: optionalText(10000),
  players: z
    .array(
      z.object({
        athlete_id: z.string().uuid(),
        cap_number: z.number().int().min(1).max(99).nullable(),
        is_starter: z.boolean(),
        is_goalkeeper: z.boolean(),
      }),
    )
    .max(30),
});
export type PlanInput = z.input<typeof planSchema>;
