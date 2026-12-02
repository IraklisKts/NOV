/**
 * Attendance formulas — docs/03-database.md §8.
 *   rate          = (present + late) / (present + late + absent + excused)
 *   adjustedRate  = (present + late) / (present + late + absent)   (excused excluded)
 * Rates are null when the denominator is 0 (never shown as 0%).
 */
export type AttendanceCounts = { present: number; late: number; absent: number; excused: number };

export function attendanceRate(c: AttendanceCounts) {
  const attended = c.present + c.late;
  const total = attended + c.absent + c.excused;
  const adjustedTotal = attended + c.absent;
  return {
    attended,
    total,
    rate: total === 0 ? null : attended / total,
    adjustedRate: adjustedTotal === 0 ? null : attended / adjustedTotal,
  };
}

export const ATTENDANCE_STATUSES = ["present", "late", "absent", "excused"] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];
