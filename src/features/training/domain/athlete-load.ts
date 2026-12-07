/**
 * Per-athlete training load from attendance: every session an athlete attended
 * (present or late) counts minutes × her own RPE (1–10) when the coach recorded
 * one, otherwise minutes × the session's planned effort (1–10).
 *
 *   acute   = load of the last 7 days
 *   chronic = average weekly load of the last 28 days
 *   ratio   = acute / chronic (acute:chronic workload ratio)
 *
 * Warning when the ratio is above 1.3, danger above 1.5, or with 3+ very hard
 * sessions (effort ≥ 8) in the last 7 days. The ratio is only judged once there
 * are at least 14 days of history, so the first weeks of a season do not alert.
 */
import { shiftDate } from "@/lib/dates";

export const RATIO_WARNING = 1.3;
export const RATIO_DANGER = 1.5;
export const HARD_EFFORT = 8;
export const HARD_SESSIONS = 3;

export type AttendedSession = { date: string; minutes: number; intensity: number | null; rpe?: number | null };
export type OverloadReason = "ratio" | "hardSessions";
export type AthleteLoad = {
  acute: number;
  chronicWeekly: number;
  ratio: number | null;
  sessions7: number;
  hard7: number;
  /** mean of the athlete's own RPE over the last 7 days, null if none recorded */
  rpe7: number | null;
  level: "danger" | "warning" | null;
  reasons: OverloadReason[];
};

export function athleteLoad(sessions: AttendedSession[], today: string): AthleteLoad {
  const from7 = shiftDate(today, -6);
  const from28 = shiftDate(today, -27);
  const done = sessions.filter((s) => s.date <= today && s.date >= from28);
  const effort = (s: AttendedSession) => s.rpe ?? s.intensity ?? 0;
  const load = (list: AttendedSession[]) => list.reduce((a, s) => a + s.minutes * effort(s), 0);
  const last7 = done.filter((s) => s.date >= from7);
  const acute = load(last7);
  const chronicWeekly = load(done) / 4;
  const firstDate = done.map((s) => s.date).sort()[0];
  const enoughHistory = firstDate != null && firstDate <= shiftDate(today, -13);
  const ratio = enoughHistory && chronicWeekly > 0 ? acute / chronicWeekly : null;
  const hard7 = last7.filter((s) => effort(s) >= HARD_EFFORT).length;
  const rpes = last7.flatMap((s) => (s.rpe != null ? [s.rpe] : []));
  const rpe7 = rpes.length ? rpes.reduce((a, b) => a + b, 0) / rpes.length : null;

  const reasons: OverloadReason[] = [];
  let level: AthleteLoad["level"] = null;
  if (ratio != null && ratio > RATIO_WARNING) {
    reasons.push("ratio");
    level = ratio > RATIO_DANGER ? "danger" : "warning";
  }
  if (hard7 >= HARD_SESSIONS) {
    reasons.push("hardSessions");
    level = level ?? "warning";
  }
  return { acute, chronicWeekly, ratio, sessions7: last7.length, hard7, rpe7, level, reasons };
}
