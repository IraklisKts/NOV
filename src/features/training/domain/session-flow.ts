/**
 * How a session is worked with around the pool: which step of its page opens,
 * when it is "now", and what is still missing before it can be closed.
 * Pure functions; `now` is always passed in.
 */

/** Club session length: 1 h 45 (docs/00-README.md, 2026-12-18). */
export const SESSION_MINUTES = 105;
export const DEFAULT_START = "18:00";
/** A session counts as "now" from this long before it starts… */
export const NOW_BEFORE_MIN = 45;
/** …until this long after it ends, so it can be closed right away. */
export const NOW_AFTER_MIN = 90;

export const SESSION_STEPS = ["plan", "attendance", "swim", "finish"] as const;
export type SessionStep = (typeof SESSION_STEPS)[number];
export const isSessionStep = (v: unknown): v is SessionStep => SESSION_STEPS.includes(v as SessionStep);

type Status = "scheduled" | "completed" | "cancelled";
type Times = { starts_at: string; ends_at: string; status: Status };

const MIN = 60_000;
const ms = (iso: string) => new Date(iso).getTime();

/** Before: the plan. Around the session: attendance. Afterwards: closing it. */
export function defaultStep(s: Times, now: Date): SessionStep {
  if (s.status === "cancelled") return "plan";
  if (s.status === "completed") return "finish";
  const t = now.getTime();
  if (t < ms(s.starts_at) - NOW_BEFORE_MIN * MIN) return "plan";
  return t <= ms(s.ends_at) ? "attendance" : "finish";
}

export type NowPhase = "soon" | "live" | "ended";

/** The session to put first on the home page, if any: one in progress or about to start wins over one just finished. */
export function currentSession<T extends Times>(sessions: T[], now: Date): { session: T; phase: NowPhase } | null {
  const t = now.getTime();
  const open = sessions
    .filter((s) => s.status === "scheduled")
    .filter((s) => t >= ms(s.starts_at) - NOW_BEFORE_MIN * MIN && t <= ms(s.ends_at) + NOW_AFTER_MIN * MIN)
    .sort((a, b) => ms(a.starts_at) - ms(b.starts_at));
  const live = open.find((s) => t >= ms(s.starts_at) && t <= ms(s.ends_at));
  if (live) return { session: live, phase: "live" };
  const soon = open.find((s) => t < ms(s.starts_at));
  if (soon) return { session: soon, phase: "soon" };
  const ended = open.at(-1);
  return ended ? { session: ended, phase: "ended" } : null;
}

export type MissingItem = "attendance" | "intensity" | "rpe";

/** What the load figures still need from a session. */
export function missingItems(s: { unrecorded: number; intensity: number | null; unrated: number }): MissingItem[] {
  const out: MissingItem[] = [];
  if (s.unrecorded > 0) out.push("attendance");
  if (s.intensity == null) out.push("intensity");
  if (s.unrated > 0) out.push("rpe");
  return out;
}

const toMinutes = (hhmm: string): number | null => {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
const toTime = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
/** Sessions end on the day they start. */
const LAST = 23 * 60 + 55;

export function durationMinutes(start: string, end: string): number | null {
  const a = toMinutes(start);
  const b = toMinutes(end);
  return a == null || b == null || b <= a ? null : b - a;
}

/** Moving the start moves the end with it, keeping the length the coach had. */
export function shiftEnd(prevStart: string, prevEnd: string, nextStart: string): string {
  const start = toMinutes(nextStart);
  if (start == null) return prevEnd;
  return toTime(Math.min(start + (durationMinutes(prevStart, prevEnd) ?? SESSION_MINUTES), LAST));
}

export type SessionDefaults = { start_time: string; end_time: string; venue_id: string | null };

/**
 * Times and venue for a new session: those of the team's latest session on the
 * same weekday, otherwise 18:00 for 1 h 45. `recent` is newest first, in Athens time.
 */
export function suggestDefaults(
  recent: { date: string; start: string; end: string; venue_id: string | null }[],
  date: string,
  defaultVenueId: string | null,
): SessionDefaults {
  const weekday = (d: string) => new Date(`${d}T12:00:00Z`).getUTCDay();
  const same = recent.find((r) => weekday(r.date) === weekday(date) && durationMinutes(r.start, r.end) != null);
  if (same) return { start_time: same.start, end_time: same.end, venue_id: same.venue_id ?? defaultVenueId };
  return { start_time: DEFAULT_START, end_time: shiftEnd("", "", DEFAULT_START), venue_id: defaultVenueId };
}
