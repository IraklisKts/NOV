import { describe, expect, it } from "vitest";
import { aerobicGroup, computeCss, computeRsa, decrementBand, paceAt, speedGroup } from "./endurance";

describe("CSS", () => {
  it("uses the shortest and longest distance swum (100 + 300 m)", () => {
    const r = computeCss([
      { distance: 100, seconds: 75 },
      { distance: 300, seconds: 263 },
    ])!;
    expect(r.css).toBeCloseTo(200 / 188, 6);
    expect(paceAt(r.css, 100)).toBeCloseTo(94, 6); // 1:34 per 100 m, as the club sheet
    expect(paceAt(r.css, 40)).toBeCloseTo(37.6, 6);
    expect(paceAt(r.css, 100, 0.9)).toBeCloseTo(104.444, 3);
  });

  it("works with 200 + 400 m and ignores a middle distance", () => {
    const r = computeCss([
      { distance: 400, seconds: 313 },
      { distance: 300, seconds: 230 },
      { distance: 200, seconds: 143 },
    ])!;
    expect(r).toMatchObject({ short: 200, long: 400 });
    expect(r.css).toBeCloseTo(200 / 170, 6);
  });

  it("needs two distances and a positive time difference", () => {
    expect(computeCss([{ distance: 100, seconds: 70 }])).toBeNull();
    expect(
      computeCss([
        { distance: 100, seconds: 80 },
        { distance: 400, seconds: 70 },
      ]),
    ).toBeNull();
  });
});

describe("RSA", () => {
  it("computes best, mean, fatigue index and decrement", () => {
    const r = computeRsa([12.27, 12.56, 13.8, 14.18, 13.4])!;
    expect(r.best).toBe(12.27);
    expect(r.worst).toBe(14.18);
    expect(r.mean).toBeCloseTo(13.242, 3);
    expect(r.fatigue).toBeCloseTo(((14.18 - 12.27) / 12.27) * 100, 6);
    expect(r.decrement).toBeCloseTo((66.21 / (12.27 * 5) - 1) * 100, 6);
  });

  it("skips missing sprints and needs at least two", () => {
    expect(computeRsa([12, null, 13, undefined, 0])!.count).toBe(2);
    expect(computeRsa([12, null])).toBeNull();
  });
});

describe("groups", () => {
  it("bands as the club template", () => {
    expect([speedGroup(12.5), speedGroup(14), speedGroup(14.01)]).toEqual(["S1", "S2", "S3"]);
    expect([aerobicGroup(41.5), aerobicGroup(46.5), aerobicGroup(47)]).toEqual(["A1", "A2", "A3"]);
    expect([decrementBand(7.9), decrementBand(14), decrementBand(14.1)]).toEqual(["good", "fair", "poor"]);
  });
});
