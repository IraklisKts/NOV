import { z } from "zod";

export const announcementSchema = z.object({
  title: z.string().trim().min(1, { message: "required" }).max(160, { message: "tooLong" }),
  body: z.string().trim().min(1, { message: "required" }).max(5000, { message: "tooLong" }),
  pinned: z.boolean(),
  expires_on: z.iso.date().nullable(),
  /** Empty = whole club (club admins only; enforced in the database). */
  team_season_ids: z.array(z.string().uuid()).max(50),
});
export type AnnouncementInput = z.infer<typeof announcementSchema>;
