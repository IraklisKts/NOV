/**
 * CSS (critical swim speed) and RSA (repeated sprint ability), as the club's
 * own test sheets and report template compute them. Performance data only.
 *
 * CSS = (d_long − d_short) / (t_long − t_short)  [m/s], from the shortest and
 * longest timed distance an athlete swam on the testing day (100 + 300/400 m,
 * or 200 + 400 m). Training pace over d metres at p % of CSS = d / (CSS × p).
 *
 * RSA = 5 × 20 m, 5″ stop. Best / worst / mean of the valid sprints;
 *   fatigue index  = (worst − best) / best × 100
 *   decrement      = (sum / (best × n) − 1) × 100
 *
 * Group thresholds below are the coaching defaults of the club template
 * (v12.2); they are guidance for training groups, not competition rules.
 */

/** Catalogue codes of the timed distances that can feed CSS. */
export const CSS_DISTANCES: Record<string, number> = {
  swim_100_free: 100,
  swim_200_free: 200,
  swim_300_free: 300,
  swim_400_free: 400,
};

/** Catalogue codes of the five RSA sprints, in order. */
export const RSA_CODES = ["rsa_20_1", "rsa_20_2", "rsa_20_3", "rsa_20_4", "rsa_20_5"] as const;

/** Intensities (fraction of CSS) of the training-pace table. */
export const CSS_ZONES = [0.9, 0.95, 1, 1.05, 1.1] as const;

export type CssResult = { css: number; short: number; long: number };

export function computeCss(times: { distance: number; seconds: number }[]): CssResult | null {
  const valid = times.filter((t) => t.distance > 0 && t.seconds > 0);
  if (valid.length < 2) return null;
  const short = valid.reduce((a, b) => (b.distance < a.distance ? b : a));
  const long = valid.reduce((a, b) => (b.distance > a.distance ? b : a));
  const dx = long.distance - short.distance;
  const dt = long.seconds - short.seconds;
  if (dx <= 0 || dt <= 0) return null;
  return { css: dx / dt, short: short.distance, long: long.distance };
}

/** Seconds to swim `distance` metres at `intensity` × CSS. */
export function paceAt(css: number, distance: number, intensity = 1): number {
  return distance / (css * intensity);
}

export type RsaResult = { best: number; worst: number; mean: number; fatigue: number; decrement: number; count: number };

export function computeRsa(sprints: (number | null | undefined)[]): RsaResult | null {
  const valid = sprints.filter((s): s is number => s != null && Number.isFinite(s) && s > 0);
  if (valid.length < 2) return null;
  const best = Math.min(...valid);
  const worst = Math.max(...valid);
  const sum = valid.reduce((a, b) => a + b, 0);
  return {
    best,
    worst,
    mean: sum / valid.length,
    fatigue: ((worst - best) / best) * 100,
    decrement: (sum / (best * valid.length) - 1) * 100,
    count: valid.length,
  };
}

/** Speed group by best 20 m sprint (seconds). */
export function speedGroup(best20: number): "S1" | "S2" | "S3" {
  return best20 <= 12.5 ? "S1" : best20 <= 14 ? "S2" : "S3";
}

/** Aerobic group by the 40 m pace at CSS (seconds). */
export function aerobicGroup(pace40: number): "A1" | "A2" | "A3" {
  return pace40 <= 41.5 ? "A1" : pace40 <= 46.5 ? "A2" : "A3";
}

/** Repeated-sprint tolerance band by decrement (%). */
export function decrementBand(decrement: number): "good" | "fair" | "poor" {
  return decrement < 8 ? "good" : decrement <= 14 ? "fair" : "poor";
}
