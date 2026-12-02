import { z } from "zod";
import { SITUATIONS } from "./domain/presets";

export const tacticMetaSchema = z.object({
  name: z.string().trim().min(1, { message: "required" }).max(120, { message: "tooLong" }),
  description: z.string().trim().max(2000),
  situation: z.enum(SITUATIONS),
  pool_length_m: z.union([z.literal(25), z.literal(30)]),
  pool_width_m: z.literal(20),
  visibility: z.enum(["private", "organization"]),
  folder_id: z.string().uuid().nullable(),
});
export type TacticMeta = z.infer<typeof tacticMetaSchema>;
