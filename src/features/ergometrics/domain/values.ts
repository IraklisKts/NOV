/**
 * Ergometric test values. Times are stored in seconds; everything else in its
 * unit. Pure functions — unit-tested in values.test.ts.
 */
export type Unit = "s" | "m" | "cm" | "km_h" | "reps" | "kg" | "points";
export type Better = "lower" | "higher";

/**
 * Parses what a coach types at the poolside.
 *  - times: "33.45", "33,45", "1:05.3", "1.05.30" (m.ss.cc), "4:31"
 *  - others: "52", "52,5"
 * Returns null for empty input, NaN for invalid input.
 */
export function parseValue(raw: string, unit: Unit): number | null {
  const s = raw.trim().replace(/\s+/g, "");
  if (s === "") return null;
  if (unit === "s") {
    const colon = s.match(/^(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?$/);
    const dotted = s.match(/^(\d{1,2})\.(\d{2})\.(\d{1,3})$/);
    const m = colon ?? dotted;
    if (m) {
      const sec = Number(m[2]);
      if (sec >= 60) return NaN;
      return round(Number(m[1]) * 60 + sec + (m[3] ? Number(`0.${m[3]}`) : 0), 3);
    }
  }
  if (!/^\d+([.,]\d{1,3})?$/.test(s)) return NaN;
  const v = Number(s.replace(",", "."));
  return v < 100000 ? round(v, 3) : NaN;
}

const round = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d;

/** Formats a value for display; times ≥ 60 s as m:ss.cc. */
export function formatValue(value: number | null | undefined, unit: Unit, decimals: number, locale = "el"): string {
  if (value == null || Number.isNaN(value)) return "—";
  if (unit === "s" && value >= 60) {
    const m = Math.floor(value / 60);
    const rest = value - m * 60;
    const sec = rest.toFixed(decimals);
    return `${m}:${rest < 10 ? "0" : ""}${sec}`;
  }
  return value.toLocaleString(locale === "el" ? "el-GR" : "en-GB", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

/**
 * Signed improvement: positive = better, whatever the direction of the test.
 * With `decimals`, rounded to the test's precision (so 0.002 s counts as no change).
 */
export function improvement(current: number, previous: number, better: Better, decimals?: number): number {
  const d = better === "lower" ? previous - current : current - previous;
  return decimals == null ? d : round(d, decimals) + 0;
}

/** Relative improvement in %, positive = better. */
export function improvementPct(current: number, previous: number, better: Better): number | null {
  if (previous === 0) return null;
  return (improvement(current, previous, better) / previous) * 100;
}

export function bestOf(values: number[], better: Better): number | null {
  if (values.length === 0) return null;
  return better === "lower" ? Math.min(...values) : Math.max(...values);
}

/** Ranks athletes 1..n (ties share the rank). */
export function rank<T extends { value: number }>(rows: T[], better: Better): (T & { rank: number })[] {
  const sorted = [...rows].sort((a, b) => (better === "lower" ? a.value - b.value : b.value - a.value));
  let prev: number | null = null;
  let prevRank = 0;
  return sorted.map((r, i) => {
    const rk = r.value === prev ? prevRank : i + 1;
    prev = r.value;
    prevRank = rk;
    return { ...r, rank: rk };
  });
}

export function mean(values: number[]): number | null {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
}

export type TargetLevel = "target" | "basic" | "below";
export type Target = { target: number; basic: number | null };

/**
 * Where a value sits against the club standard of the athlete's age group:
 * "target" (meets the target), "basic" (meets the minimum only), "below".
 */
export function targetLevel(value: number, t: Target | undefined, better: Better): TargetLevel | null {
  if (!t) return null;
  const meets = (ref: number) => (better === "lower" ? value <= ref : value >= ref);
  if (meets(t.target)) return "target";
  if (t.basic != null && meets(t.basic)) return "basic";
  return "below";
}
