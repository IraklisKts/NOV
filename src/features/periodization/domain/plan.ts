import { addDays, daysBetween, mondayOf, overlaps } from "./dates";

export const PHASES = ["general_prep", "specific_prep", "pre_competition", "taper", "competition", "recovery"] as const;
export type Phase = (typeof PHASES)[number];
export type Profile = "u14" | "u16";
export type Priority = "A" | "B" | "C";

export type Target = { startsOn: string; endsOn: string; priority: Priority };

export type ZoneSplit = [number, number, number, number, number];
export type ContentSplit = { swimLong: number; swimShort: number; technique: number; tactics: number; games: number };

export type WeekPlan = {
  weekStart: string;
  phase: Phase;
  load: number;
  zones: ZoneSplit;
  content: ContentSplit;
};

/**
 * Weekly intensity split (Z1…Z5, % of swimming/conditioning volume) per phase.
 * u14: aerobic emphasis, Z1+Z2 > 58 %, Z5 < 6 % (incomplete glycolytic maturation).
 * u16: introduces Z4 (~18 %) while keeping ~50 % in Z1–Z2.
 */
export const ZONE_SPLIT: Record<Profile, Record<Phase, ZoneSplit>> = {
  u14: {
    general_prep: [28, 34, 20, 13, 5],
    specific_prep: [26, 34, 20, 15, 5],
    pre_competition: [26, 33, 19, 17, 5],
    taper: [35, 30, 15, 15, 5],
    competition: [40, 25, 15, 15, 5],
    recovery: [50, 35, 10, 5, 0],
  },
  u16: {
    general_prep: [20, 32, 24, 18, 6],
    specific_prep: [18, 32, 24, 18, 8],
    pre_competition: [18, 32, 22, 20, 8],
    taper: [28, 30, 17, 17, 8],
    competition: [35, 25, 15, 17, 8],
    recovery: [50, 35, 10, 5, 0],
  },
};

/** Share of training time per content type: long / short swimming, technique, tactics, games & friendlies. */
export const CONTENT_SPLIT: Record<Phase, ContentSplit> = {
  general_prep: { swimLong: 35, swimShort: 10, technique: 25, tactics: 20, games: 10 },
  specific_prep: { swimLong: 25, swimShort: 15, technique: 20, tactics: 25, games: 15 },
  pre_competition: { swimLong: 15, swimShort: 15, technique: 15, tactics: 30, games: 25 },
  taper: { swimLong: 10, swimShort: 15, technique: 15, tactics: 30, games: 30 },
  competition: { swimLong: 5, swimShort: 10, technique: 10, tactics: 35, games: 40 },
  recovery: { swimLong: 30, swimShort: 0, technique: 35, tactics: 15, games: 20 },
};

const BASE_LOAD: Record<Phase, number> = {
  general_prep: 6,
  specific_prep: 7,
  pre_competition: 7,
  taper: 4,
  competition: 3,
  recovery: 3,
};

/** Phase of the week starting `monday` for one track (age group), from its targets. */
export function phaseOf(monday: string, targets: Target[]): { phase: Phase; target: Target | null } {
  const sunday = addDays(monday, 6);
  const main = targets.filter((t) => t.priority !== "C");
  const current = main.find((t) => overlaps(t.startsOn, t.endsOn, monday, sunday));
  if (current) return { phase: "competition", target: current };

  const next = main.filter((t) => t.startsOn > sunday).sort((a, b) => a.startsOn.localeCompare(b.startsOn))[0];
  const weeksTo = next ? daysBetween(monday, mondayOf(next.startsOn)) / 7 : Infinity;
  const prev = main.filter((t) => t.endsOn < monday).sort((a, b) => b.endsOn.localeCompare(a.endsOn))[0];
  const justCompeted = prev && mondayOf(prev.endsOn) === addDays(monday, -7);

  if (weeksTo === 1) return { phase: "taper", target: next };
  if (justCompeted && weeksTo > 3) return { phase: "recovery", target: next ?? null };
  if (weeksTo <= (next?.priority === "A" ? 3 : 2)) return { phase: "pre_competition", target: next };
  if (weeksTo <= 7) return { phase: "specific_prep", target: next };
  return { phase: "general_prep", target: next ?? null };
}

/**
 * Weekly plan for one track between two dates. Preparation weeks wave 3:1
 * (load builds for three weeks, the fourth unloads); B targets get a lighter taper;
 * a C target (friendly, small tournament) only lowers that week's load.
 */
export function planTrack({
  from,
  to,
  targets,
  profile,
}: {
  from: string;
  to: string;
  targets: Target[];
  profile: Profile;
}): WeekPlan[] {
  const weeks: WeekPlan[] = [];
  let prepRun = 0;
  for (let monday = mondayOf(from); monday <= to; monday = addDays(monday, 7)) {
    const { phase, target } = phaseOf(monday, targets);
    let load = BASE_LOAD[phase];
    if (phase === "general_prep" || phase === "specific_prep") {
      const step = prepRun % 4;
      load = step === 3 ? 5 : load + step;
      prepRun += 1;
    } else {
      prepRun = 0;
    }
    if (phase === "taper" && target?.priority === "B") load += 1;
    const sunday = addDays(monday, 6);
    if (targets.some((t) => t.priority === "C" && overlaps(t.startsOn, t.endsOn, monday, sunday))) load -= 1;
    weeks.push({
      weekStart: monday,
      phase,
      load: Math.max(1, Math.min(10, load)),
      zones: [...ZONE_SPLIT[profile][phase]] as ZoneSplit,
      content: { ...CONTENT_SPLIT[phase] },
    });
  }
  return weeks;
}
