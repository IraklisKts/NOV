import type { Phase, Profile } from "./plan";

export type ZoneCode = "Z1" | "Z2" | "Z3" | "Z4" | "Z5";
/** How a repetition is swum (translated in the UI: periodization.swim.variant.*). */
export type Variant =
  "free" | "head_up" | "legs" | "mixed" | "ball" | "descend" | "start" | "counter" | "easy" | "paddles" | "heavy_ball";
export type Part = { reps: number; dist: number; variant: Variant; rest: number };
export type SwimSet = {
  id: string;
  zone: ZoneCode;
  /** base = volume (preparation, recovery); sharp = quality (run-in to competitions) */
  mode: "base" | "sharp" | "any";
  rounds?: number;
  roundRest?: number;
  parts: Part[];
};

/** Pool width used for sets: every distance is a multiple of it. */
export const LANE = 20;
/** Longest repetition (club preference: preparation stays at or below 200 m). */
export const MAX_REP = 200;

const p = (reps: number, dist: number, variant: Variant, rest: number): Part => ({ reps, dist, variant, rest });

/**
 * Swimming sets for water polo in a 20 m pool (widths), by club zone. Distances in
 * metres (multiples of 20, at most 200), rest in seconds. Equipment: paddles, heavy balls.
 */
export const SWIM_SETS: SwimSet[] = [
  { id: "z1a", zone: "Z1", mode: "any", parts: [p(1, 200, "easy", 0), p(4, 40, "legs", 15)] },
  { id: "z1b", zone: "Z1", mode: "any", parts: [p(4, 100, "mixed", 20)] },
  { id: "z1c", zone: "Z1", mode: "any", parts: [p(1, 200, "easy", 0), p(4, 20, "head_up", 15)] },

  { id: "z2a", zone: "Z2", mode: "base", parts: [p(8, 200, "free", 20)] },
  { id: "z2b", zone: "Z2", mode: "base", rounds: 3, roundRest: 30, parts: [p(4, 100, "free", 15), p(2, 40, "legs", 15)] },
  { id: "z2c", zone: "Z2", mode: "base", parts: [p(12, 120, "free", 20)] },
  { id: "z2d", zone: "Z2", mode: "base", parts: [p(6, 200, "paddles", 20)] },
  { id: "z2e", zone: "Z2", mode: "base", rounds: 4, roundRest: 30, parts: [p(3, 100, "free", 10), p(1, 100, "paddles", 0)] },
  { id: "z2f", zone: "Z2", mode: "sharp", parts: [p(6, 100, "free", 15), p(4, 40, "head_up", 15)] },
  { id: "z2g", zone: "Z2", mode: "sharp", parts: [p(4, 200, "free", 20)] },

  { id: "z3a", zone: "Z3", mode: "base", parts: [p(6, 200, "free", 30)] },
  { id: "z3b", zone: "Z3", mode: "base", parts: [p(4, 200, "descend", 30)] },
  { id: "z3c", zone: "Z3", mode: "base", parts: [p(8, 160, "free", 30)] },
  { id: "z3d", zone: "Z3", mode: "base", parts: [p(8, 100, "paddles", 20)] },
  { id: "z3e", zone: "Z3", mode: "sharp", parts: [p(12, 100, "free", 15)] },
  { id: "z3f", zone: "Z3", mode: "sharp", rounds: 2, roundRest: 60, parts: [p(4, 100, "free", 15), p(4, 40, "head_up", 20)] },

  { id: "z4a", zone: "Z4", mode: "base", parts: [p(10, 100, "free", 20)] },
  { id: "z4b", zone: "Z4", mode: "base", rounds: 4, roundRest: 60, parts: [p(3, 100, "free", 15)] },
  { id: "z4c", zone: "Z4", mode: "base", parts: [p(8, 40, "head_up", 20), p(4, 200, "free", 30)] },
  { id: "z4d", zone: "Z4", mode: "base", parts: [p(8, 60, "heavy_ball", 30)] },
  { id: "z4e", zone: "Z4", mode: "sharp", parts: [p(16, 40, "free", 10)] },
  { id: "z4f", zone: "Z4", mode: "sharp", rounds: 2, roundRest: 60, parts: [p(6, 40, "ball", 20)] },
  { id: "z4g", zone: "Z4", mode: "sharp", parts: [p(6, 100, "free", 20)] },

  { id: "z5a", zone: "Z5", mode: "any", parts: [p(8, 20, "free", 40)] },
  { id: "z5b", zone: "Z5", mode: "any", parts: [p(10, 20, "start", 30)] },
  { id: "z5c", zone: "Z5", mode: "any", rounds: 2, roundRest: 90, parts: [p(6, 20, "ball", 30)] },
  { id: "z5d", zone: "Z5", mode: "any", rounds: 4, roundRest: 120, parts: [p(4, 20, "counter", 20)] },
  { id: "z5e", zone: "Z5", mode: "any", parts: [p(8, 20, "heavy_ball", 40)] },
];

/** Pace relative to CSS pace used to estimate a set's duration and the target times. */
export const ZONE_RATIO: Record<ZoneCode, number> = { Z1: 1.25, Z2: 1.14, Z3: 1.06, Z4: 1, Z5: 0.9 };
const VARIANT_RATIO: Record<Variant, number> = {
  free: 1,
  head_up: 1.08,
  legs: 1.6,
  mixed: 1.15,
  ball: 1.15,
  descend: 1,
  start: 1,
  counter: 1,
  easy: 1,
  paddles: 0.95,
  heavy_ball: 1.3,
};
/** Typical CSS pace (s / 100 m) of the profile, for duration estimates only. */
const REF_PACE: Record<Profile, number> = { u14: 92, u16: 85 };
/** Volume factor of the phase (reps scale; sprints are never scaled up). */
const PHASE_VOLUME: Record<Phase, number> = {
  general_prep: 1,
  specific_prep: 1,
  pre_competition: 0.9,
  taper: 0.7,
  competition: 0.6,
  recovery: 0.8,
};

export function modeOf(phase: Phase): "base" | "sharp" {
  return phase === "pre_competition" || phase === "taper" || phase === "competition" ? "sharp" : "base";
}

/** The set adapted to phase and profile (fewer reps when tapering; U14 sprint volume capped). */
export function adapt(set: SwimSet, phase: Phase, profile: Profile): SwimSet {
  const factor = PHASE_VOLUME[phase] * (profile === "u14" && set.zone === "Z5" ? 0.75 : 1);
  return {
    ...set,
    parts: set.parts.map((x) => (x.reps <= 1 ? x : { ...x, reps: Math.max(2, Math.round(x.reps * factor)) })),
  };
}

export function setDistance(set: SwimSet): number {
  return (set.rounds ?? 1) * set.parts.reduce((a, x) => a + x.reps * x.dist, 0);
}

/** Estimated minutes (swimming + rests) for a reference athlete of the profile. */
export function setMinutes(set: SwimSet, profile: Profile, cssPace = REF_PACE[profile]): number {
  const round = set.parts.reduce(
    (a, x) => a + x.reps * ((x.dist / 100) * cssPace * ZONE_RATIO[set.zone] * VARIANT_RATIO[x.variant] + x.rest),
    0,
  );
  const rounds = set.rounds ?? 1;
  return Math.round((rounds * round + (rounds - 1) * (set.roundRest ?? 0)) / 60);
}

/** Scales repetitions (or rounds) so the set lasts about `minutes`; shrinks freely, grows at most 30 %. */
export function fit(set: SwimSet, minutes: number, profile: Profile): SwimSet {
  const est = setMinutes(set, profile);
  if (!est) return set;
  const factor = Math.min(1.3, minutes / est);
  if (Math.abs(factor - 1) < 0.1) return set;
  if (set.rounds && set.rounds > 1) return { ...set, rounds: Math.max(1, Math.round(set.rounds * factor)) };
  return {
    ...set,
    parts: set.parts.map((x) => (x.reps <= 1 ? x : { ...x, reps: Math.max(2, Math.round(x.reps * factor)) })),
  };
}

/**
 * Suggested set for a swimming block: same zone, suitable for the phase, fitted to the
 * block's minutes; `seed` (e.g. day of the year) rotates between equally good sets so
 * consecutive days differ.
 */
export function suggestSet(
  block: { zone: ZoneCode; minutes: number },
  phase: Phase,
  profile: Profile,
  seed = 0,
): { set: SwimSet; minutes: number; distance: number } | null {
  const mode = modeOf(phase);
  const candidates = SWIM_SETS.filter((s) => s.zone === block.zone && (s.mode === "any" || s.mode === mode))
    .map((s) => fit(adapt(s, phase, profile), block.minutes, profile))
    .map((s) => ({ set: s, minutes: setMinutes(s, profile), distance: setDistance(s) }));
  if (candidates.length === 0) return null;
  const best = Math.min(...candidates.map((c) => Math.abs(c.minutes - block.minutes)));
  const near = candidates.filter((c) => Math.abs(c.minutes - block.minutes) <= best + 3);
  return near[Math.abs(seed) % near.length];
}

/** Target time per repetition (seconds) for a group's CSS pace, or null where effort is maximal / not timed. */
export function repTarget(part: Part, zone: ZoneCode, cssPace: number): number | null {
  if (zone === "Z5" || part.dist < 40 || ["legs", "ball", "easy", "heavy_ball"].includes(part.variant)) return null;
  return (part.dist / 100) * cssPace * ZONE_RATIO[zone] * VARIANT_RATIO[part.variant];
}

/** 92.4 → "1:32", 41.2 → "41″" */
export function formatRep(seconds: number): string {
  const s = Math.round(seconds);
  return s < 60 ? `${s}″` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
