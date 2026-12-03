import { describe, expect, it } from "vitest";
import { bestOf, formatValue, improvement, improvementPct, parseValue, rank, targetLevel } from "./values";

describe("parseValue", () => {
  it("parses seconds with dot or comma", () => {
    expect(parseValue("33.45", "s")).toBe(33.45);
    expect(parseValue("33,45", "s")).toBe(33.45);
  });
  it("parses minutes", () => {
    expect(parseValue("1:05.3", "s")).toBe(65.3);
    expect(parseValue("4:31", "s")).toBe(271);
    expect(parseValue("1.05.30", "s")).toBe(65.3);
  });
  it("rejects invalid input and treats empty as null", () => {
    expect(parseValue("", "s")).toBeNull();
    expect(parseValue("1:75", "s")).toBeNaN();
    expect(parseValue("abc", "cm")).toBeNaN();
    expect(parseValue("1:05", "cm")).toBeNaN();
  });
  it("parses other units", () => {
    expect(parseValue("52,5", "km_h")).toBe(52.5);
    expect(parseValue(" 41 ", "cm")).toBe(41);
  });
});

describe("formatValue", () => {
  it("formats long times as m:ss.cc", () => {
    expect(formatValue(65.3, "s", 2)).toBe("1:05.30");
    expect(formatValue(271, "s", 2)).toBe("4:31.00");
  });
  it("uses the locale decimal separator", () => {
    expect(formatValue(33.45, "s", 2, "el")).toBe("33,45");
    expect(formatValue(33.45, "s", 2, "en")).toBe("33.45");
    expect(formatValue(null, "s", 2)).toBe("—");
  });
});

describe("improvement", () => {
  it("is positive when a time drops", () => {
    expect(improvement(32.9, 33.4, "lower")).toBeCloseTo(0.5);
    expect(improvement(34, 33, "lower")).toBe(-1);
  });
  it("is positive when a jump rises", () => {
    expect(improvement(45, 40, "higher")).toBe(5);
    expect(improvementPct(44, 40, "higher")).toBeCloseTo(10);
    expect(improvementPct(1, 0, "higher")).toBeNull();
  });
  it("finds the best and ranks with ties", () => {
    expect(bestOf([33, 31, 32], "lower")).toBe(31);
    expect(bestOf([33, 31, 32], "higher")).toBe(33);
    expect(rank([{ value: 31 }, { value: 30 }, { value: 31 }], "lower").map((r) => r.rank)).toEqual([1, 2, 2]);
  });
});

describe("improvement with precision", () => {
  it("treats sub-precision changes as no change", () => {
    expect(improvement(15.446, 15.448, "lower", 2)).toBe(0);
    expect(improvement(15.2, 15.448, "lower", 2)).toBe(0.25);
  });
});

describe("targetLevel", () => {
  it("compares against target and minimum in the right direction", () => {
    const swim = { target: 32.5, basic: 34.5 };
    expect(targetLevel(32.4, swim, "lower")).toBe("target");
    expect(targetLevel(33.9, swim, "lower")).toBe("basic");
    expect(targetLevel(35, swim, "lower")).toBe("below");
    expect(targetLevel(46, { target: 45, basic: 40 }, "higher")).toBe("target");
    expect(targetLevel(39, { target: 45, basic: null }, "higher")).toBe("below");
    expect(targetLevel(39, undefined, "higher")).toBeNull();
  });
});
