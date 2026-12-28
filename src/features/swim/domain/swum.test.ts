import { describe, expect, it } from "vitest";
import {
  formatSet,
  monthRange,
  monthWeeks,
  parseSets,
  setMetres,
  shiftMonth,
  summariseSwim,
  swumSetsSchema,
  totalMetres,
  weekDays,
  type SwimSession,
  type SwumSet,
} from "./swum";

const set = (rounds: number, reps: number, distance: number, zone: SwumSet["zone"] = null): SwumSet => ({
  rounds,
  reps,
  distance,
  zone,
  variant: "free",
});
const session = (id: string, date: string, sets: SwumSet[], intensity: number | null = 6): SwimSession => ({
  id,
  date,
  minutes: 105,
  intensity,
  sets,
});

describe("sets", () => {
  it("counts rounds × repetitions × distance", () => {
    expect(setMetres(set(3, 4, 100))).toBe(1200);
    expect(totalMetres([set(1, 8, 20), set(2, 6, 40), set(1, 1, 200)])).toBe(840);
    expect(totalMetres([])).toBe(0);
  });
  it("writes a set the way it is written at the pool", () => {
    expect(formatSet(set(3, 4, 100))).toBe("3 × 4 × 100");
    expect(formatSet(set(1, 8, 20))).toBe("8 × 20");
    expect(formatSet(set(1, 1, 200))).toBe("200");
  });
  it("refuses impossible sets", () => {
    expect(swumSetsSchema.safeParse([set(1, 0, 100)]).success).toBe(false);
    expect(swumSetsSchema.safeParse([set(1, 4, 2.5)]).success).toBe(false);
    expect(swumSetsSchema.safeParse([set(1, 4, 100, "Z2")]).success).toBe(true);
  });
});

describe("parseSets", () => {
  const read = (text: string) => parseSets(text).sets.map((s) => [s.rounds, s.reps, s.distance, s.zone]);
  it("reads the coaches' notation, with the Greek χ and μ", () => {
    expect(read("5 χ 200μ\n3 χ 4 χ 100μ")).toEqual([
      [1, 5, 200, null],
      [3, 4, 100, null],
    ]);
    expect(totalMetres(parseSets("5 χ 200μ\n3 χ 4 χ 100μ").sets)).toBe(2200);
    expect(read("12 χ 40μ και 10 χ 20μ")).toEqual([
      [1, 12, 40, null],
      [1, 10, 20, null],
    ]);
  });
  it("accepts x, ×, * with or without spaces, zones and single distances", () => {
    expect(read("5x200, 3×4×100 Z3; 8*20m ζ5 + 200")).toEqual([
      [1, 5, 200, null],
      [3, 4, 100, "Z3"],
      [1, 8, 20, "Z5"],
      [1, 1, 200, null],
    ]);
  });
  it("keeps what it did not understand instead of guessing", () => {
    expect(parseSets("5x200 πεταλούδα")).toMatchObject({ sets: [{ reps: 5, distance: 200 }], rest: "πεταλούδα" });
    expect(parseSets("200x5000").sets).toEqual([]);
    expect(parseSets("200x5000").rest).toBe("200x5000");
    expect(parseSets("")).toEqual({ sets: [], rest: "" });
  });
});

describe("periods", () => {
  it("lists Monday to Sunday of a date's week", () => {
    const d = weekDays("2026-12-30");
    expect(d).toHaveLength(7);
    expect([d[0]!.from, d[6]!.from]).toEqual(["2026-12-28", "2027-01-03"]);
  });
  it("splits a month into weeks that cover it exactly once", () => {
    for (const month of ["2026-12", "2027-02", "2028-02", "2027-08"]) {
      const weeks = monthWeeks(month);
      const { from, to } = monthRange(month);
      expect(weeks[0]!.from).toBe(from);
      expect(weeks.at(-1)!.to).toBe(to);
      const days = weeks.reduce((a, w) => a + Number(w.to.slice(8)) - Number(w.from.slice(8)) + 1, 0);
      expect(days).toBe(Number(to.slice(8)));
    }
    expect(monthWeeks("2026-12").map((w) => w.from.slice(8))).toEqual(["01", "07", "14", "21", "28"]);
  });
  it("moves across years", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2027-01", -1)).toBe("2026-12");
  });
});

describe("summariseSwim", () => {
  const sessions = [
    session("a", "2026-12-28", [set(4, 1, 200, "Z2"), set(1, 8, 20, "Z5")]),
    session("b", "2026-12-28", [set(1, 4, 40)], null),
    session("c", "2026-12-30", [], 8),
    session("d", "2027-01-02", [set(1, 10, 100, "Z4")]),
  ];
  it("adds up metres per zone, double sessions of a day included", () => {
    const day = summariseSwim(sessions, { from: "2026-12-28", to: "2026-12-28" });
    expect(day.byZone).toEqual({ Z1: 0, Z2: 800, Z3: 0, Z4: 0, Z5: 160, none: 160 });
    expect(day.metres).toBe(1120);
    expect(day.sessions).toBe(2);
    expect(day.load).toBe(630); // the unrated session adds no load
  });
  it("knows which sessions have no metres yet", () => {
    const week = summariseSwim(sessions, { from: "2026-12-28", to: "2027-01-03" });
    expect([week.sessions, week.recorded, week.metres]).toEqual([4, 3, 2120]);
  });
  it("gives the same total by day as for the whole week, and by week as for the month", () => {
    const days = weekDays("2026-12-28").map((d) => summariseSwim(sessions, d).metres);
    expect(days.reduce((a, b) => a + b, 0)).toBe(2120);
    const weeks = monthWeeks("2026-12").map((w) => summariseSwim(sessions, w).metres);
    expect(weeks.reduce((a, b) => a + b, 0)).toBe(summariseSwim(sessions, monthRange("2026-12")).metres);
  });
});
