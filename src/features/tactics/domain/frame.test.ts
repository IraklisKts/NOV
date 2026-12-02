import { describe, expect, it } from "vitest";
import { frameDataSchema, interpolate, nextCap, type FrameData } from "./frame";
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
