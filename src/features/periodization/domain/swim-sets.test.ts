import { describe, expect, it } from "vitest";
import { adapt, formatRep, repTarget, setDistance, setMinutes, suggestSet, SWIM_SETS } from "./swim-sets";

describe("swim sets", () => {
  it("has base and sharp options for every aerobic and threshold zone", () => {
    for (const zone of ["Z2", "Z3", "Z4"] as const) {
      expect(SWIM_SETS.some((s) => s.zone === zone && s.mode === "base")).toBe(true);
      expect(SWIM_SETS.some((s) => s.zone === zone && s.mode === "sharp")).toBe(true);
    }
  });

  it("estimates distance and duration", () => {
    const z2a = SWIM_SETS.find((s) => s.id === "z2a")!;
    expect(setDistance(z2a)).toBe(1600);
    // 4 × (4 × 85 × 1.14 + 30) s ≈ 28 min
    expect(setMinutes(z2a, "u16")).toBe(28);
  });

  it("picks a set of the block's zone that fits its minutes, and rotates with the seed", () => {
    const a = suggestSet({ zone: "Z2", minutes: 30 }, "general_prep", "u16", 0)!;
    expect(a.set.zone).toBe("Z2");
    expect(Math.abs(a.minutes - 30)).toBeLessThanOrEqual(4);
    for (const minutes of [10, 15, 20, 35]) {
      const s = suggestSet({ zone: "Z2", minutes }, "general_prep", "u14", 3)!;
      expect(Math.abs(s.minutes - minutes)).toBeLessThanOrEqual(5);
    }
    const ids = new Set([0, 1, 2, 3].map((seed) => suggestSet({ zone: "Z2", minutes: 30 }, "general_prep", "u16", seed)!.set.id));
    expect(ids.size).toBeGreaterThan(1);
  });

  it("uses quality sets and less volume close to competitions", () => {
    const s = suggestSet({ zone: "Z4", minutes: 15 }, "taper", "u16")!;
    expect(["z4d", "z4e", "z4f"]).toContain(s.set.id);
    const z2b = SWIM_SETS.find((x) => x.id === "z2b")!;
    expect(adapt(z2b, "taper", "u16").parts[0].reps).toBe(6);
  });

  it("caps sprint volume for U14", () => {
    const z5a = SWIM_SETS.find((x) => x.id === "z5a")!;
    expect(adapt(z5a, "general_prep", "u14").parts[0].reps).toBe(6);
  });

  it("gives target times only where the effort is timed", () => {
    expect(repTarget({ reps: 4, dist: 400, variant: "free", rest: 30 }, "Z2", 82.5)).toBeCloseTo(376.2, 1);
    expect(repTarget({ reps: 8, dist: 25, variant: "free", rest: 40 }, "Z5", 82.5)).toBeNull();
    expect(repTarget({ reps: 4, dist: 50, variant: "legs", rest: 15 }, "Z1", 82.5)).toBeNull();
    expect(formatRep(376.2)).toBe("6:16");
    expect(formatRep(41.2)).toBe("41″");
  });
});
