import { attendanceRate, type AttendanceStatus } from "./attendance";

export type Mark = { sessionId: string; date: string; status: AttendanceStatus | null };

export type AthleteAttendance = {
  counts: { present: number; late: number; absent: number; excused: number; unrecorded: number };
  rate: number | null;
  /** consecutive attended sessions counted back from the most recent recorded one */
  streak: number;
  /** consecutive unexcused absences counted back from the most recent recorded one */
  absentRun: number;
};

/** Number of consecutive absences that triggers a follow-up flag. */
export const ABSENT_ALERT = 3;

/** Per-athlete summary; `marks` must be ordered oldest → newest. */
export function summarise(marks: Mark[]): AthleteAttendance {
  const counts = { present: 0, late: 0, absent: 0, excused: 0, unrecorded: 0 };
  for (const m of marks) {
    if (m.status == null) counts.unrecorded++;
    else counts[m.status]++;
  }
  const recorded = marks.filter((m) => m.status != null);
  let streak = 0;
  for (let i = recorded.length - 1; i >= 0; i--) {
    const s = recorded[i].status;
    if (s === "present" || s === "late") streak++;
    else if (s === "excused") continue;
    else break;
  }
  let absentRun = 0;
  for (let i = recorded.length - 1; i >= 0; i--) {
    if (recorded[i].status === "absent") absentRun++;
    else break;
  }
  return { counts, rate: attendanceRate(counts).rate, streak, absentRun };
}
