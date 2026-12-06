/**
 * Planned training load (team level, no athlete data).
 *   load (arbitrary units) = minutes × intensity (session effort 1–10)
 * Sessions without an intensity count their minutes but not their load
 * (shown as "unrated"). Cancelled sessions are excluded by the caller.
 * Minutes of a session are split evenly between its focus areas.
 */
export const FOCUS_AREAS = [
  "swimming",
  "technique",
  "tactics",
  "shooting",
  "physical",
  "game",
  "goalkeeping",
  "recovery",
] as const;
export type FocusArea = (typeof FOCUS_AREAS)[number];

export const FOCUS_COLORS: Record<FocusArea, string> = {
  swimming: "#0ea5e9",
  technique: "#8b5cf6",
  tactics: "#211452",
  shooting: "#e30613",
  physical: "#f59e0b",
  game: "#16a34a",
  goalkeeping: "#db2777",
  recovery: "#94a3b8",
};

export type LoadSession = { week: string; minutes: number; intensity: number | null; focus: string[] };

export type WeekLoad = {
  week: string;
  sessions: number;
  minutes: number;
  load: number;
  unrated: number;
  avgIntensity: number | null;
  byFocus: Partial<Record<FocusArea | "unspecified", number>>;
  /** change in load vs the previous listed week, as a fraction (0.3 = +30 %) */
  change: number | null;
};

export function weeklyLoad(sessions: LoadSession[], weeks: string[]): WeekLoad[] {
  const out = weeks.map<WeekLoad>((week) => {
    const list = sessions.filter((s) => s.week === week);
    const rated = list.filter((s) => s.intensity != null);
    const byFocus: WeekLoad["byFocus"] = {};
    for (const s of list) {
      const areas = s.focus.filter((f): f is FocusArea => (FOCUS_AREAS as readonly string[]).includes(f));
      const keys: (FocusArea | "unspecified")[] = areas.length ? areas : ["unspecified"];
      for (const k of keys) byFocus[k] = (byFocus[k] ?? 0) + s.minutes / keys.length;
    }
    const ratedMinutes = rated.reduce((a, s) => a + s.minutes, 0);
    return {
      week,
      sessions: list.length,
      minutes: list.reduce((a, s) => a + s.minutes, 0),
      load: rated.reduce((a, s) => a + s.minutes * s.intensity!, 0),
      unrated: list.length - rated.length,
      avgIntensity: ratedMinutes ? rated.reduce((a, s) => a + s.minutes * s.intensity!, 0) / ratedMinutes : null,
      byFocus,
      change: null,
    };
  });
  for (let i = 1; i < out.length; i++) {
    const prev = out[i - 1].load;
    out[i].change = prev > 0 ? (out[i].load - prev) / prev : null;
  }
  return out;
}

/** A week-on-week load increase above this is flagged. */
export const LOAD_SPIKE = 0.3;
