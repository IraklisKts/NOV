import { z } from "zod";

/**
 * Tactical frame document, schema_version 1 (ADR 0007).
 * Coordinates are METRES from the pool centre: x along the length (goals at
 * ±length/2; our team attacks +x), y across the width (±width/2).
 */
export const FRAME_SCHEMA_VERSION = 1;

const coord = z.number().finite().min(-25).max(25);

export const tokenSchema = z.object({
  id: z.string().min(1).max(40),
  kind: z.enum(["own", "opp", "own_gk", "opp_gk", "ball"]),
  cap: z.number().int().min(1).max(99).nullable().optional(),
  x: coord,
  y: coord,
});
export const arrowSchema = z.object({
  id: z.string().min(1).max(40),
  kind: z.enum(["move", "pass", "shot"]),
  points: z.array(coord).length(4),
});
export const textSchema = z.object({
  id: z.string().min(1).max(40),
  x: coord,
  y: coord,
  text: z.string().min(1).max(80),
});
export const zoneSchema = z.object({
  id: z.string().min(1).max(40),
  x: coord,
  y: coord,
  w: z.number().finite().min(0.2).max(40),
  h: z.number().finite().min(0.2).max(30),
});

export const frameDataSchema = z.object({
  tokens: z.array(tokenSchema).max(30).default([]),
  arrows: z.array(arrowSchema).max(40).default([]),
  texts: z.array(textSchema).max(20).default([]),
  zones: z.array(zoneSchema).max(10).default([]),
});
export type Token = z.infer<typeof tokenSchema>;
export type Arrow = z.infer<typeof arrowSchema>;
export type TextNote = z.infer<typeof textSchema>;
export type Zone = z.infer<typeof zoneSchema>;
export type FrameData = z.infer<typeof frameDataSchema>;

export const frameSchema = z.object({
  duration_ms: z.number().int().min(300).max(10000),
  caption: z.string().max(200).nullable(),
  data: frameDataSchema,
});
export type Frame = z.infer<typeof frameSchema>;

export const emptyFrame = (): Frame => ({
  duration_ms: 1500,
  caption: null,
  data: { tokens: [], arrows: [], texts: [], zones: [] },
});

export function newId(prefix: string): string {
  return `${prefix}${Math.random().toString(36).slice(2, 9)}`;
}

/** Lowest free cap number for a team (1–13), or null when all are used. */
export function nextCap(tokens: Token[], team: "own" | "opp"): number | null {
  const used = new Set(tokens.filter((t) => t.kind === team || t.kind === `${team}_gk`).map((t) => t.cap));
  for (let c = 1; c <= 13; c++) if (!used.has(c)) return c;
  return null;
}

export function clampToPool(x: number, y: number, length: number, width: number) {
  return {
    x: Math.max(-length / 2 - 1, Math.min(length / 2 + 1, x)),
    y: Math.max(-width / 2, Math.min(width / 2, y)),
  };
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

/**
 * Frame shown at progress t (0–1) between two frames: tokens with the same id
 * move smoothly; tokens only in `b` appear at t=1; arrows/texts/zones switch at
 * the midpoint.
 */
export function interpolate(a: FrameData, b: FrameData, t: number): FrameData {
  const k = ease(Math.max(0, Math.min(1, t)));
  const byId = new Map(a.tokens.map((tok) => [tok.id, tok]));
  const tokens = b.tokens
    .filter((tok) => byId.has(tok.id) || t >= 1)
    .map((tok) => {
      const from = byId.get(tok.id);
      return from ? { ...tok, x: lerp(from.x, tok.x, k), y: lerp(from.y, tok.y, k) } : tok;
    });
  const decor = t < 0.5 ? a : b;
  return { tokens, arrows: decor.arrows, texts: decor.texts, zones: decor.zones };
}

/** Total animation length: frame 0 is the start position, each later frame's duration is its transition. */
export function totalDuration(frames: { duration_ms: number }[]): number {
  return frames.slice(1).reduce((sum, f) => sum + f.duration_ms, 0);
}

/** Board state at time tMs of the play (clamped), plus the index of the frame being approached. */
export function frameAt(frames: { duration_ms: number; data: FrameData }[], tMs: number): { data: FrameData; index: number } {
  if (frames.length === 1 || tMs <= 0) return { data: frames[0].data, index: 0 };
  let start = 0;
  for (let i = 1; i < frames.length; i++) {
    const end = start + frames[i].duration_ms;
    if (tMs < end)
      return { data: interpolate(frames[i - 1].data, frames[i].data, (tMs - start) / frames[i].duration_ms), index: i };
    start = end;
  }
  return { data: frames[frames.length - 1].data, index: frames.length - 1 };
}

/** Start time (ms) of frame i in the play. */
export function frameStart(frames: { duration_ms: number }[], i: number): number {
  return totalDuration(frames.slice(0, i + 1));
}

/**
 * Next position implied by the arrows: each movement arrow moves the player
 * whose cap is nearest its start (within 2 m) to its end; a pass or shot moves
 * the ball to its end. Arrows are consumed (not copied to the result).
 */
export function applyArrows(data: FrameData, reach = 2): FrameData {
  const tokens = data.tokens.map((t) => ({ ...t }));
  const moved = new Set<string>();
  for (const a of data.arrows) {
    const [x1, y1, x2, y2] = a.points;
    if (a.kind === "move") {
      let best: (typeof tokens)[number] | null = null;
      let bestD = reach;
      for (const t of tokens) {
        if (t.kind === "ball" || moved.has(t.id)) continue;
        const d = Math.hypot(t.x - x1, t.y - y1);
        if (d <= bestD) {
          best = t;
          bestD = d;
        }
      }
      if (best) {
        best.x = x2;
        best.y = y2;
        moved.add(best.id);
      }
    } else {
      const ball = tokens.find((t) => t.kind === "ball");
      if (ball) {
        ball.x = x2;
        ball.y = y2;
      }
    }
  }
  return { tokens, arrows: [], texts: data.texts, zones: data.zones };
}

/**
 * Mirrors a frame: axis "y" flips top/bottom (left/right side of the goal),
 * axis "x" swaps the ends of the pool (attack the other goal).
 */
export function mirrorData(data: FrameData, axis: "x" | "y"): FrameData {
  const fx = axis === "x" ? -1 : 1;
  const fy = axis === "y" ? -1 : 1;
  return {
    tokens: data.tokens.map((t) => ({ ...t, x: t.x * fx, y: t.y * fy })),
    arrows: data.arrows.map((a) => ({
      ...a,
      points: [a.points[0] * fx, a.points[1] * fy, a.points[2] * fx, a.points[3] * fy],
    })),
    texts: data.texts.map((t) => ({ ...t, x: t.x * fx, y: t.y * fy })),
    zones: data.zones.map((z) => ({
      ...z,
      x: axis === "x" ? -(z.x + z.w) : z.x,
      y: axis === "y" ? -(z.y + z.h) : z.y,
    })),
  };
}

/** Offset of a ball held by a player (in front of the cap, metres). */
export const BALL_IN_HAND = { x: 0.55, y: -0.5 };

/**
 * Snaps a ball dropped at (x, y) into the hand of the nearest player within
 * `reach` metres; otherwise leaves it where it was dropped.
 */
export function snapBall(tokens: Token[], x: number, y: number, reach = 1.2): { x: number; y: number } {
  let best: Token | null = null;
  let bestD = reach;
  for (const t of tokens) {
    if (t.kind === "ball") continue;
    const d = Math.hypot(t.x - x, t.y - y);
    if (d <= bestD) {
      best = t;
      bestD = d;
    }
  }
  return best ? { x: best.x + BALL_IN_HAND.x, y: best.y + BALL_IN_HAND.y } : { x, y };
}

/** Movements between two frames (same token id, moved more than 0.2 m) for trails. */
export function movements(
  from: FrameData,
  to: FrameData,
): { id: string; kind: Token["kind"]; points: [number, number, number, number] }[] {
  const byId = new Map(from.tokens.map((t) => [t.id, t]));
  return to.tokens.flatMap((t) => {
    const f = byId.get(t.id);
    if (!f || Math.hypot(f.x - t.x, f.y - t.y) < 0.2) return [];
    return [{ id: t.id, kind: t.kind, points: [f.x, f.y, t.x, t.y] as [number, number, number, number] }];
  });
}
