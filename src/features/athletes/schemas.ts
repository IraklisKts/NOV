import { z } from "zod";

export const POSITIONS = ["goalkeeper", "centre_forward", "centre_back", "driver", "wing", "utility"] as const;
export const ATHLETE_STATUSES = ["active", "injured", "inactive", "left_club"] as const;
export const ROSTER_ROLES = ["regular", "guest", "trial"] as const;

const name = z.string().trim().min(1, { message: "required" }).max(80, { message: "tooLong" });

/**
 * The ONLY athlete fields collected in the pilot (data minimisation,
 * docs/01-prd.md §5.B). Adding a field requires a club decision.
 */
export const athleteSchema = z.object({
  first_name: name,
  last_name: name,
  date_of_birth: z.iso
    .date({ message: "required" })
    .refine((d) => d > "1940-01-01" && d <= new Date().toISOString().slice(0, 10), { message: "invalid" }),
  position: z.enum(POSITIONS, { message: "required" }),
  default_cap_number: z
    .number({ message: "invalid" })
    .int()
    .min(1, { message: "invalid" })
    .max(99, { message: "invalid" })
    .nullable(),
  status: z.enum(ATHLETE_STATUSES),
});
export type AthleteInput = z.infer<typeof athleteSchema>;

export const createAthleteSchema = athleteSchema.extend({
  roster_role: z.enum(ROSTER_ROLES),
  /** team season the new athlete joins (one the user manages) */
  team_season_id: z.string().uuid({ message: "required" }),
});
export type CreateAthleteInput = z.infer<typeof createAthleteSchema>;

/** Converts Zod issues to { field: [translationKey] } for the form. */
export function fieldErrorsFrom(error: z.ZodError): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "_");
    (out[key] ??= []).push(issue.message);
  }
  return out;
}
