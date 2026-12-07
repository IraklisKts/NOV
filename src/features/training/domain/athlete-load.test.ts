import { describe, expect, it } from "vitest";
import { athleteLoad } from "./athlete-load";

const today = "2027-01-31";
// one 90′ session at effort 5 every other day over the four weeks
const steady = Array.from({ length: 14 }, (_, i) => ({
  date: `2027-01-${String(4 + i * 2).padStart(2, "0")}`,
  minutes: 90,
  intensity: 5,
}));

describe("athleteLoad", () => {
  it("is quiet for a steady load", () => {
    const r = athleteLoad(steady, today);
    expect(r.ratio).toBeCloseTo(1, 0);
    expect(r.level).toBeNull();
  });

  it("warns when the last week jumps above the 4-week average", () => {
    const extra = ["2027-01-25", "2027-01-27", "2027-01-29", "2027-01-31"].map((date) => ({
      date,
      minutes: 120,
      intensity: 7,
    }));
    const r = athleteLoad([...steady, ...extra], today);
    expect(r.ratio!).toBeGreaterThan(1.5);
    expect(r.level).toBe("danger");
    expect(r.reasons).toContain("ratio");
  });

  it("flags three very hard sessions in a week", () => {
    const hard = steady.map((s) => (s.date >= "2027-01-25" ? { ...s, intensity: 9 } : s));
    const r = athleteLoad(hard, today);
    expect(r.hard7).toBeGreaterThanOrEqual(3);
    expect(r.reasons).toContain("hardSessions");
    expect(r.level).not.toBeNull();
  });

  it("does not judge the ratio without two weeks of history", () => {
    const r = athleteLoad([{ date: "2027-01-30", minutes: 120, intensity: 8 }], today);
    expect(r.ratio).toBeNull();
    expect(r.level).toBeNull();
  });

  it("uses the athlete's own RPE instead of the session effort when recorded", () => {
    const own = steady.map((s) => (s.date >= "2027-01-25" ? { ...s, rpe: 9 } : s));
    const r = athleteLoad(own, today);
    expect(r.acute).toBe(athleteLoad(steady, today).acute * (9 / 5));
    expect(r.rpe7).toBe(9);
    expect(r.reasons).toContain("hardSessions");
  });

  it("ignores future and unrated sessions", () => {
    const r = athleteLoad(
      [...steady, { date: "2027-02-02", minutes: 120, intensity: 9 }, { date: "2027-01-30", minutes: 60, intensity: null }],
      today,
    );
    expect(r.acute).toBe(athleteLoad(steady, today).acute);
  });
});
