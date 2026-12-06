import { addDays, isoWeekday, overlaps } from "./dates";
import type { ContentSplit, Phase } from "./plan";

/** Training-focus tags of a session (training_sessions.focus). */
export type Focus = "swimming" | "technique" | "tactics" | "shooting" | "physical" | "game" | "goalkeeping" | "recovery";

export type BlockKind =
  | "warmup"
  | "swim_long"
  | "swim_short"
  | "legs"
  | "technique"
  | "shooting"
  | "tactics_6v6"
  | "special_situations"
  | "counters"
  | "game"
  | "friendly"
  | "activation"
  | "dryland"
  | "load_extra"
  | "taper_individual"
  | "cooldown";

export type PlannedBlock = { kind: BlockKind; minutes: number; zone?: "Z1" | "Z2" | "Z3" | "Z4" | "Z5" };

export type PlannedSession = {
  date: string;
  slot: "am" | "pm";
  /** Thursday–Saturday: both age groups train together */
  joint: boolean;
  kind: "training" | "activation" | "dryland";
  focus: Focus[];
  intensity: number;
  minutes: number;
  blocks: PlannedBlock[];
};

export type WeekInput = {
  weekStart: string;
  /** the team's own track (e.g. Κορασίδες) */
  primary: { phase: Phase; load: number; content: ContentSplit; competitions: { startsOn: string; endsOn: string }[] };
  /** the age group that joins on joint days (e.g. Νεάνιδες), if planned */
  secondary?: { phase: Phase; competitions: { startsOn: string; endsOn: string }[] } | null;
  /** ISO weekdays with an extra morning session */
  amDays: number[];
  /** ISO weekdays when both groups train together */
  jointDays?: number[];
};

type Theme = {
  weights: Record<keyof ContentSplit, number>;
  longZone: "Z2" | "Z3";
  shortZone: "Z4" | "Z5";
  gameKind: "game" | "friendly";
  tactic: "tactics_6v6" | "special_situations" | "counters";
};

/** Weekly skeleton: what each afternoon leans towards (Monday = 1). */
const THEMES: Record<number, Theme> = {
  1: {
    weights: { swimLong: 3, swimShort: 0, technique: 3, tactics: 1, games: 1 },
    longZone: "Z2",
    shortZone: "Z4",
    gameKind: "game",
    tactic: "tactics_6v6",
  },
  2: {
    weights: { swimLong: 2, swimShort: 1, technique: 3, tactics: 1, games: 0 },
    longZone: "Z3",
    shortZone: "Z4",
    gameKind: "game",
    tactic: "counters",
  },
  3: {
    weights: { swimLong: 1, swimShort: 3, technique: 2, tactics: 2, games: 1 },
    longZone: "Z2",
    shortZone: "Z5",
    gameKind: "game",
    tactic: "tactics_6v6",
  },
  4: {
    weights: { swimLong: 2, swimShort: 1, technique: 1, tactics: 3, games: 1 },
    longZone: "Z2",
    shortZone: "Z4",
    gameKind: "game",
    tactic: "special_situations",
  },
  5: {
    weights: { swimLong: 1, swimShort: 2, technique: 1, tactics: 3, games: 2 },
    longZone: "Z3",
    shortZone: "Z4",
    gameKind: "game",
    tactic: "counters",
  },
  6: {
    weights: { swimLong: 0, swimShort: 1, technique: 0, tactics: 2, games: 4 },
    longZone: "Z2",
    shortZone: "Z5",
    gameKind: "friendly",
    tactic: "tactics_6v6",
  },
};

const LOAD_PHASES: Phase[] = ["general_prep", "specific_prep", "pre_competition"];
const EASY_PHASES: Phase[] = ["taper", "competition"];

const round5 = (n: number) => Math.max(0, Math.round(n / 5) * 5);

function onCompetition(date: string, comps: { startsOn: string; endsOn: string }[]): boolean {
  return comps.some((c) => overlaps(c.startsOn, c.endsOn, date, date));
}

/** Afternoon length from the week's load (1–10). */
export function pmMinutes(load: number): number {
  return load >= 8 ? 120 : load >= 6 ? 105 : load >= 4 ? 90 : 75;
}

/**
 * Sessions of one week (Monday–Saturday, Sunday off). Content minutes follow the
 * week's content split, shaped by each day's theme; days of the primary track's
 * competitions are left free and the day before is an activation session.
 * On joint days, if one age group tapers while the other is loading, the loading
 * group gets an extra block and the tapering one an individual (reduced) block.
 */
export function planWeekSessions(input: WeekInput): PlannedSession[] {
  const { weekStart, primary, secondary, amDays } = input;
  const jointDays = input.jointDays ?? [4, 5, 6];
  const sessions: PlannedSession[] = [];
  const recovery = primary.phase === "recovery";

  for (let i = 0; i < 6; i++) {
    const date = addDays(weekStart, i);
    const dow = isoWeekday(date);
    if (onCompetition(date, primary.competitions)) continue;
    const joint = jointDays.includes(dow) && !!secondary && !onCompetition(date, secondary.competitions);
    const dayBefore = onCompetition(addDays(date, 1), primary.competitions);

    // Morning: dryland + aerobic swimming (not on activation days, nor in competition weeks)
    if (amDays.includes(dow) && !dayBefore && primary.phase !== "competition") {
      const easy = recovery || primary.phase === "taper";
      sessions.push({
        date,
        slot: "am",
        joint: false,
        kind: "dryland",
        focus: ["physical", "swimming"],
        intensity: easy ? 3 : 5,
        minutes: easy ? 60 : 75,
        blocks: [
          { kind: "dryland", minutes: easy ? 25 : 35 },
          { kind: "swim_long", minutes: easy ? 30 : 35, zone: easy ? "Z1" : "Z2" },
          { kind: "cooldown", minutes: 5 },
        ],
      });
    }

    if (dayBefore) {
      sessions.push({
        date,
        slot: "pm",
        joint,
        kind: "activation",
        focus: ["tactics", "swimming"],
        intensity: 4,
        minutes: 60,
        blocks: [
          { kind: "warmup", minutes: 10 },
          { kind: "activation", minutes: 15, zone: "Z5" },
          { kind: "special_situations", minutes: 25 },
          { kind: "cooldown", minutes: 10 },
        ],
      });
      continue;
    }

    const theme = THEMES[dow];
    const total = pmMinutes(primary.load);
    const extra = joint && secondary ? twoTrackBlock(primary.phase, secondary.phase) : null;
    const contentMinutes = total - 20 - (extra?.minutes ?? 0);
    const c = primary.content;
    const score = {
      swimLong: theme.weights.swimLong * c.swimLong,
      swimShort: theme.weights.swimShort * c.swimShort,
      technique: theme.weights.technique * c.technique,
      tactics: theme.weights.tactics * c.tactics,
      games: theme.weights.games * c.games,
    };
    const sum = Object.values(score).reduce((a, b) => a + b, 0) || 1;
    const mins = Object.fromEntries(Object.entries(score).map(([k, v]) => [k, round5((contentMinutes * v) / sum)])) as Record<
      keyof ContentSplit,
      number
    >;
    // Rounding: give the difference to tactics (or technique in recovery weeks)
    const diff = contentMinutes - Object.values(mins).reduce((a, b) => a + b, 0);
    mins[recovery ? "technique" : "tactics"] = Math.max(0, mins[recovery ? "technique" : "tactics"] + diff);

    const easy = EASY_PHASES.includes(primary.phase);
    const blocks: PlannedBlock[] = [{ kind: "warmup", minutes: 10 }];
    if (mins.swimLong)
      blocks.push({ kind: "swim_long", minutes: mins.swimLong, zone: recovery ? "Z1" : easy ? "Z2" : theme.longZone });
    if (mins.swimShort) blocks.push({ kind: "swim_short", minutes: mins.swimShort, zone: theme.shortZone });
    if (mins.technique) {
      const shoot = dow === 2 || dow === 5;
      blocks.push({ kind: shoot ? "shooting" : "technique", minutes: mins.technique });
    }
    if (mins.tactics) blocks.push({ kind: recovery ? "tactics_6v6" : theme.tactic, minutes: mins.tactics });
    if (mins.games) {
      const friendly =
        theme.gameKind === "friendly" && (primary.phase === "pre_competition" || primary.phase === "specific_prep");
      blocks.push({ kind: friendly ? "friendly" : "game", minutes: mins.games });
    }
    if (extra) blocks.push(extra);
    blocks.push({ kind: "cooldown", minutes: 10 });

    const focus = new Set<Focus>();
    if (mins.swimLong || mins.swimShort) focus.add("swimming");
    if (mins.technique) focus.add(dow === 2 || dow === 5 ? "shooting" : "technique");
    if (mins.tactics) focus.add("tactics");
    if (mins.games) focus.add("game");
    if (recovery) focus.add("recovery");

    const intensityByPhase: Record<Phase, number> = {
      general_prep: 6,
      specific_prep: 7,
      pre_competition: 7,
      taper: 5,
      competition: 4,
      recovery: 3,
    };
    const hard = theme.shortZone === "Z5" || theme.tactic === "counters";
    sessions.push({
      date,
      slot: "pm",
      joint,
      kind: "training",
      focus: [...focus],
      intensity: Math.min(10, intensityByPhase[primary.phase] + (hard && LOAD_PHASES.includes(primary.phase) ? 2 : 0)),
      minutes: total,
      blocks,
    });
  }
  return sessions;
}

/**
 * Joint session, different needs: the tapering group (e.g. Κορασίδες before their
 * championship) gets an individual reduced block while the loading group keeps working.
 */
function twoTrackBlock(primary: Phase, secondary: Phase): PlannedBlock | null {
  const primaryEasy = EASY_PHASES.includes(primary);
  const secondaryEasy = EASY_PHASES.includes(secondary);
  if (primaryEasy && LOAD_PHASES.includes(secondary)) return { kind: "load_extra", minutes: 15, zone: "Z4" };
  if (secondaryEasy && LOAD_PHASES.includes(primary)) return { kind: "taper_individual", minutes: 15, zone: "Z2" };
  return null;
}
