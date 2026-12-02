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
