import { z } from "zod";

export const liveEventSchema = z.object({
  id: z.string().uuid(),
  match_id: z.string().uuid(),
  period: z.number().int().min(1).max(9),
  clock_seconds: z.number().int().min(0).max(1800).nullable(),
  side: z.enum(["own", "opponent"]),
  type: z.enum(["shot", "steal", "turnover", "exclusion", "penalty_foul", "timeout", "substitution", "goalkeeper_change"]),
  actor_athlete_id: z.string().uuid().nullable(),
  secondary_athlete_id: z.string().uuid().nullable(),
  goalkeeper_athlete_id: z.string().uuid().nullable(),
  shot_outcome: z.enum(["goal", "saved", "missed", "blocked", "post"]).nullable(),
  situation: z.enum(["even", "man_up", "man_down", "counterattack", "penalty"]).nullable(),
  location_x: z.number().min(-20).max(20).nullable(),
  location_y: z.number().min(-15).max(15).nullable(),
  device_id: z.string().max(64).nullable(),
  client_created_at: z.string().datetime(),
});
export type LiveEvent = z.infer<typeof liveEventSchema>;
