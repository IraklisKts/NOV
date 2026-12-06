import { z } from "zod";
import { ATTENDANCE_STATUSES } from "./domain/attendance";
import { FOCUS_AREAS } from "./domain/load";

const time = z.string().regex(/^\d{2}:\d{2}$/, { message: "invalid" });
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { message: "tooLong" })
    .transform((v) => (v === "" ? null : v))
    .nullable();

export const sessionSchema = z
  .object({
    date: z.iso.date({ message: "required" }),
    start_time: time,
    end_time: time,
    venue_id: z.string().uuid().nullable(),
    title: optionalText(120),
    objectives: optionalText(2000),
    description: optionalText(5000),
    intensity: z.number().int().min(1).max(10).nullable(),
    focus: z.array(z.enum(FOCUS_AREAS)).max(6).default([]),
  })
  .refine((v) => v.end_time > v.start_time, { path: ["end_time"], message: "endBeforeStart" });
export type SessionInput = z.input<typeof sessionSchema>;

export const seriesSchema = z
  .object({
    weekdays: z.array(z.number().int().min(1).max(7)).min(1, { message: "required" }),
    starts_on: z.iso.date({ message: "required" }),
    until: z.iso.date({ message: "required" }),
    start_time: time,
    end_time: time,
    venue_id: z.string().uuid().nullable(),
    title: optionalText(120),
    objectives: optionalText(2000),
  })
  .refine((v) => v.end_time > v.start_time, { path: ["end_time"], message: "endBeforeStart" })
  .refine((v) => v.until >= v.starts_on, { path: ["until"], message: "endBeforeStart" });
export type SeriesInput = z.input<typeof seriesSchema>;

export const attendanceSchema = z.object({
  session_id: z.string().uuid(),
  athlete_id: z.string().uuid(),
  status: z.enum(ATTENDANCE_STATUSES),
  minutes_late: z.number().int().min(1).max(240).nullable(),
});
export type AttendanceInput = z.infer<typeof attendanceSchema>;
