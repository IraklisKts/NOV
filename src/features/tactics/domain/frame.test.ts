import { describe, expect, it } from "vitest";
import {
  applyArrows,
  BALL_IN_HAND,
  frameAt,
  frameDataSchema,
  frameStart,
  interpolate,
  mirrorData,
  movements,
  nextCap,
  snapBall,
  totalDuration,
  type FrameData,
} from "./frame";
import { presetFrame, SITUATIONS } from "./presets";

describe("tactical frames", () => {
  it("every preset produces a valid frame inside the pool, with unique ids and caps", () => {
    for (const situation of SITUATIONS) {
      for (const length of [25, 30]) {
        const f = presetFrame(situation, length);
        expect(frameDataSchema.safeParse(f).success).toBe(true);
        const ids = f.tokens.map((t) => t.id);
        expect(new Set(ids).size).toBe(ids.length);
        for (const team of ["own", "opp"] as const) {
          const caps = f.tokens.filter((t) => t.kind.startsWith(team)).map((t) => t.cap);
          expect(new Set(caps).size).toBe(caps.length);
        }
        for (const t of f.tokens) {
          expect(Math.abs(t.x)).toBeLessThanOrEqual(length / 2);
          expect(Math.abs(t.y)).toBeLessThanOrEqual(10);
        }
      }
    }
  });

  it("man-up preset has 6 attackers v 5 field defenders (plus goalkeepers)", () => {
    const f = presetFrame("man_up_6v5", 25);
    expect(f.tokens.filter((t) => t.kind === "own").length).toBe(6);
    expect(f.tokens.filter((t) => t.kind === "opp").length).toBe(5);
  });

  it("nextCap picks the lowest free number per team", () => {
    const f = presetFrame("penalty", 25); // opp GK cap 1, own cap 5
    expect(nextCap(f.tokens, "own")).toBe(1);
    expect(nextCap(f.tokens, "opp")).toBe(2);
  });

  it("interpolates matching tokens and switches decorations at the midpoint", () => {
    const a: FrameData = { tokens: [{ id: "x", kind: "own", cap: 2, x: 0, y: 0 }], arrows: [], texts: [], zones: [] };
    const b: FrameData = {
      tokens: [
        { id: "x", kind: "own", cap: 2, x: 10, y: 4 },
        { id: "new", kind: "ball", cap: null, x: 1, y: 1 },
      ],
      arrows: [{ id: "a", kind: "pass", points: [0, 0, 1, 1] }],
      texts: [],
      zones: [],
    };
    expect(interpolate(a, b, 0).tokens).toEqual([{ id: "x", kind: "own", cap: 2, x: 0, y: 0 }]);
    const mid = interpolate(a, b, 0.5);
    expect(mid.tokens[0].x).toBeCloseTo(5);
    expect(mid.arrows).toHaveLength(1);
    const end = interpolate(a, b, 1);
    expect(end.tokens).toHaveLength(2);
    expect(end.tokens[0]).toMatchObject({ x: 10, y: 4 });
  });

  it("rejects out-of-range or oversized frames", () => {
    expect(frameDataSchema.safeParse({ tokens: [{ id: "a", kind: "own", x: 99, y: 0 }] }).success).toBe(false);
    expect(
      frameDataSchema.safeParse({ tokens: Array.from({ length: 31 }, (_, i) => ({ id: `t${i}`, kind: "own", x: 0, y: 0 })) })
        .success,
    ).toBe(false);
  });
});

describe("playback timeline", () => {
  const f = (x: number, duration_ms = 1000) => ({
    duration_ms,
    data: { tokens: [{ id: "a", kind: "own" as const, cap: 2, x, y: 0 }], arrows: [], texts: [], zones: [] },
  });
  const frames = [f(0), f(10, 1000), f(20, 2000)];

  it("computes total length and frame start times", () => {
    expect(totalDuration(frames)).toBe(3000);
    expect(frameStart(frames, 0)).toBe(0);
    expect(frameStart(frames, 1)).toBe(1000);
    expect(frameStart(frames, 2)).toBe(3000);
  });

  it("returns the interpolated board at any time", () => {
    expect(frameAt(frames, 0).data.tokens[0].x).toBe(0);
    expect(frameAt(frames, 500).data.tokens[0].x).toBeCloseTo(5);
    expect(frameAt(frames, 500).index).toBe(1);
    expect(frameAt(frames, 2000).data.tokens[0].x).toBeCloseTo(15);
    expect(frameAt(frames, 99_999).data.tokens[0].x).toBe(20);
  });
});

describe("applyArrows", () => {
  it("moves the nearest player along a movement arrow and the ball along a pass", () => {
    const next = applyArrows({
      tokens: [
        { id: "p2", kind: "own", cap: 2, x: 0, y: 0 },
        { id: "p3", kind: "own", cap: 3, x: 5, y: 0 },
        { id: "ball", kind: "ball", cap: null, x: 5, y: 0 },
      ],
      arrows: [
        { id: "m", kind: "move", points: [0.5, 0.3, 3, 4] },
        { id: "p", kind: "pass", points: [5, 0, 3, 4] },
      ],
      texts: [],
      zones: [],
    });
    expect(next.tokens.find((t) => t.id === "p2")).toMatchObject({ x: 3, y: 4 });
    expect(next.tokens.find((t) => t.id === "p3")).toMatchObject({ x: 5, y: 0 });
    expect(next.tokens.find((t) => t.id === "ball")).toMatchObject({ x: 3, y: 4 });
    expect(next.arrows).toEqual([]);
  });

  it("ignores movement arrows that start far from any player", () => {
    const data = {
      tokens: [{ id: "p2", kind: "own" as const, cap: 2, x: 0, y: 0 }],
      arrows: [{ id: "m", kind: "move" as const, points: [9, 9, 1, 1] }],
      texts: [],
      zones: [],
    };
    expect(applyArrows(data).tokens[0]).toMatchObject({ x: 0, y: 0 });
  });
});

describe("board helpers", () => {
  const data = {
    tokens: [
      { id: "a", kind: "own" as const, cap: 2, x: 3, y: 4 },
      { id: "ball", kind: "ball" as const, cap: null, x: 0, y: 0 },
    ],
    arrows: [{ id: "r", kind: "move" as const, points: [1, 2, 3, 4] }],
    texts: [],
    zones: [{ id: "z", x: 1, y: 1, w: 2, h: 3 }],
  };
  it("mirrors top/bottom and swaps ends", () => {
    const m = mirrorData(data, "y");
    expect(m.tokens[0]).toMatchObject({ x: 3, y: -4 });
    expect(m.arrows[0].points).toEqual([1, -2, 3, -4]);
    expect(m.zones[0]).toMatchObject({ x: 1, y: -4 });
    const s = mirrorData(data, "x");
    expect(s.tokens[0]).toMatchObject({ x: -3, y: 4 });
    expect(s.zones[0]).toMatchObject({ x: -3, y: 1 });
    expect(mirrorData(mirrorData(data, "x"), "x")).toEqual(data);
  });
  it("snaps the ball to the nearest player within reach", () => {
    expect(snapBall(data.tokens, 3.5, 4.5)).toEqual({ x: 3 + BALL_IN_HAND.x, y: 4 + BALL_IN_HAND.y });
    expect(snapBall(data.tokens, 8, 8)).toEqual({ x: 8, y: 8 });
  });
  it("lists the movements between frames", () => {
    const next = { ...data, tokens: [{ ...data.tokens[0], x: 6 }, data.tokens[1]] };
    expect(movements(data, next)).toEqual([{ id: "a", kind: "own", points: [3, 4, 6, 4] }]);
  });
});
