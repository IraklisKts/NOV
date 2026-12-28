/**
 * Swum metres of the team: what was actually swum in each session, recorded as sets
 * (rounds × repetitions × distance) with an optional intensity zone.
 *
 *   metres of a set = rounds × reps × distance
 *
 * Totals are per athlete who did the whole session (a set of 4 × 100 m is 400 m), not
 * multiplied by the number of athletes. Cancelled sessions are excluded by the caller.
 */
import { z } from "zod";
import { mondayOf } from "@/features/periodization/domain/dates";
import { shiftDate } from "@/lib/dates";

export const SWIM_ZONES = ["Z1", "Z2", "Z3", "Z4", "Z5"] as const;
export type SwimZone = (typeof SWIM_ZONES)[number];
/** Stack order of the chart: easy zones at the base, sets without a zone on top. */
export const ZONE_KEYS = [...SWIM_ZONES, "none"] as const;
export type ZoneKey = (typeof ZONE_KEYS)[number];

export const SWIM_VARIANTS = [
  "free",
  "legs",
  "mixed",
  "head_up",
  "ball",
  "paddles",
  "heavy_ball",
  "descend",
  "start",
  "counter",
  "easy",
] as const;

export const swumSetSchema = z.object({
  rounds: z.number().int().min(1).max(20),
  reps: z.number().int().min(1).max(100),
  distance: z.number().int().min(5).max(2000),
  zone: z.enum(SWIM_ZONES).nullable(),
  variant: z.enum(SWIM_VARIANTS),
});
export const swumSetsSchema = z.array(swumSetSchema).max(40);
export type SwumSet = z.infer<typeof swumSetSchema>;

export const setMetres = (s: Pick<SwumSet, "rounds" | "reps" | "distance">): number => s.rounds * s.reps * s.distance;
export const totalMetres = (sets: Pick<SwumSet, "rounds" | "reps" | "distance">[]): number =>
  sets.reduce((a, s) => a + setMetres(s), 0);

/** "3 × 4 × 100", "8 × 20", "200" — the way the coaches write a set (rounds × reps × distance). */
export function formatSet(s: Pick<SwumSet, "rounds" | "reps" | "distance">): string {
  if (s.rounds > 1) return `${s.rounds} × ${s.reps} × ${s.distance}`;
  return s.reps > 1 ? `${s.reps} × ${s.distance}` : String(s.distance);
}

/**
 * Reads sets typed the way coaches write them: "5x200, 3 χ 4 χ 100μ Z3 και 200".
 * The last number is always the distance; x, ×, * and the Greek χ all work, and a
 * zone may follow (Z3 or Ζ3). `rest` is whatever could not be understood.
 */
export function parseSets(text: string): { sets: SwumSet[]; rest: string } {
  const X = "\\s*[xχ×*]\\s*";
  const re = new RegExp(
    `(\\d+)(?:${X}(\\d+))?(?:${X}(\\d+))?(?:\\s*(?:μέτρα|μετρα|μ|m)(?![\\p{L}])\\.?)?(?:\\s*[zζ]\\s*([1-5])(?!\\d))?`,
    "giu",
  );
  const sets: SwumSet[] = [];
  const rest = text.replace(re, (whole, a: string, b?: string, c?: string, zone?: string) => {
    const n = [a, b, c].filter((v): v is string => v != null).map(Number);
    const distance = n.pop()!;
    const parsed = swumSetSchema.safeParse({
      distance,
      reps: n.pop() ?? 1,
      rounds: n.pop() ?? 1,
      zone: zone ? `Z${zone}` : null,
      variant: "free",
    });
    if (!parsed.success) return whole;
    sets.push(parsed.data);
    return " ";
  });
  const left = rest
    .replace(/(?<!\p{L})(και|and)(?!\p{L})/giu, " ")
    .replace(/[\s,;+·•.-]+/g, " ")
    .trim();
  return { sets, rest: left };
}

export type SwimSession = {
  id: string;
  /** Athens date */
  date: string;
  minutes: number;
  /** session effort 1–10, null = not rated */
  intensity: number | null;
  sets: SwumSet[];
};

/** A day of the week, or a week (clipped to its month). Dates inclusive. */
export type Range = { from: string; to: string };

export type SwimBucket = Range & {
  metres: number;
  byZone: Record<ZoneKey, number>;
  sessions: number;
  /** sessions with recorded sets */
  recorded: number;
  /** training load of all sessions: minutes × effort (same as the load page) */
  load: number;
};

const emptyZones = (): Record<ZoneKey, number> => ({ Z1: 0, Z2: 0, Z3: 0, Z4: 0, Z5: 0, none: 0 });

export function summariseSwim(sessions: SwimSession[], range: Range): SwimBucket {
  const byZone = emptyZones();
  const list = sessions.filter((s) => s.date >= range.from && s.date <= range.to);
  for (const s of list) for (const x of s.sets) byZone[x.zone ?? "none"] += setMetres(x);
  return {
    ...range,
    byZone,
    metres: Object.values(byZone).reduce((a, b) => a + b, 0),
    sessions: list.length,
    recorded: list.filter((s) => s.sets.length > 0).length,
    load: list.reduce((a, s) => a + s.minutes * (s.intensity ?? 0), 0),
  };
}

/** The seven days (Monday–Sunday) of the week that contains `date`. */
export function weekDays(date: string): Range[] {
  const monday = mondayOf(date);
  return Array.from({ length: 7 }, (_, i) => shiftDate(monday, i)).map((d) => ({ from: d, to: d }));
}

export function monthRange(month: string): Range {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, "0")}` };
}

/** Weeks (Monday–Sunday) of a month, clipped to it, so that they add up to the month. */
export function monthWeeks(month: string): Range[] {
  const { from, to } = monthRange(month);
  const out: Range[] = [];
  for (let monday = mondayOf(from); monday <= to; monday = shiftDate(monday, 7)) {
    const sunday = shiftDate(monday, 6);
    out.push({ from: monday < from ? from : monday, to: sunday > to ? to : sunday });
  }
  return out;
}

export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7);
}
