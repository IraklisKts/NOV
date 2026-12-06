/** Club intensity zones: pace per 100 m relative to the athlete's CSS pace. */
export type Zone = {
  code: string;
  /** pace = CSS pace × ratio; null = open-ended */
  paceRatioFast: number | null;
  paceRatioSlow: number | null;
};

/** CSS (m/s) → seconds per 100 m */
export function cssPace(cssMs: number): number {
  return 100 / cssMs;
}

/** Pace range of a zone in seconds per 100 m; `fast` ≤ `slow`, null where the zone is open-ended. */
export function zonePace(cssMs: number, zone: Zone): { fast: number | null; slow: number | null } {
  const p = cssPace(cssMs);
  return {
    fast: zone.paceRatioFast == null ? null : p * zone.paceRatioFast,
    slow: zone.paceRatioSlow == null ? null : p * zone.paceRatioSlow,
  };
}

/** 90.8 → "1:30.8" */
export function formatPace(seconds: number): string {
  const tenths = Math.round(seconds * 10);
  const m = Math.floor(tenths / 600);
  const s = (tenths % 600) / 10;
  return `${m}:${s.toFixed(1).padStart(4, "0")}`;
}

/** "1:30.8 – 1:37.3", "> 1:40.6" (slower than), "< 1:14.3" (faster than) */
export function formatZonePace(range: { fast: number | null; slow: number | null }): string {
  const { fast, slow } = range;
  if (fast != null && slow != null)
    return Math.abs(fast - slow) < 0.05 ? formatPace(fast) : `${formatPace(fast)} – ${formatPace(slow)}`;
  if (fast != null) return `> ${formatPace(fast)}`;
  if (slow != null) return `< ${formatPace(slow)}`;
  return "—";
}
