import { describe, expect, it } from "vitest";
import { weeklyLoad } from "./load";
import { summarise } from "./attendance-report";

describe("weeklyLoad", () => {
  const sessions = [
    { week: "2026-11-02", minutes: 120, intensity: 3, focus: ["swimming", "tactics"] },
    { week: "2026-11-02", minutes: 90, intensity: null, focus: [] },
    { week: "2026-11-09", minutes: 120, intensity: 5, focus: ["game"] },
  ];
  const [w1, w2, w3] = weeklyLoad(sessions, ["2026-11-02", "2026-11-09", "2026-11-16"]);

  it("sums minutes and load (minutes × intensity), counting unrated sessions", () => {
    expect(w1).toMatchObject({ sessions: 2, minutes: 210, load: 360, unrated: 1, avgIntensity: 3 });
    expect(w3).toMatchObject({ sessions: 0, minutes: 0, load: 0, avgIntensity: null });
  });
  it("splits minutes between focus areas", () => {
    expect(w1.byFocus).toEqual({ swimming: 60, tactics: 60, unspecified: 90 });
  });
  it("computes the week-on-week change", () => {
    expect(w1.change).toBeNull();
    expect(w2.change).toBeCloseTo(600 / 360 - 1);
    expect(w3.change).toBe(-1);
  });
});

describe("attendance summary", () => {
  const m = (status: "present" | "late" | "absent" | "excused" | null, i: number) => ({
    sessionId: String(i),
    date: `2026-11-${String(i).padStart(2, "0")}`,
    status,
  });
  it("counts streaks, skipping excused and unrecorded sessions", () => {
    const s = summarise([m("absent", 1), m("present", 2), m("excused", 3), m("late", 4), m(null, 5)]);
    expect(s.streak).toBe(2);
    expect(s.absentRun).toBe(0);
    expect(s.counts).toEqual({ present: 1, late: 1, absent: 1, excused: 1, unrecorded: 1 });
    expect(s.rate).toBe(0.5);
  });
  it("detects consecutive absences", () => {
    const s = summarise([m("present", 1), m("absent", 2), m("absent", 3), m("absent", 4)]);
    expect(s.absentRun).toBe(3);
    expect(s.streak).toBe(0);
  });
});
