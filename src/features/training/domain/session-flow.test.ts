import { describe, expect, it } from "vitest";
import {
  currentSession,
  defaultStep,
  durationMinutes,
  isSessionStep,
  missingItems,
  shiftEnd,
  suggestDefaults,
} from "./session-flow";

const s = (start: string, end: string, status: "scheduled" | "completed" | "cancelled" = "scheduled") => ({
  starts_at: `2026-12-29T${start}:00Z`,
  ends_at: `2026-12-29T${end}:00Z`,
  status,
});
const at = (time: string) => new Date(`2026-12-29T${time}:00Z`);

describe("defaultStep", () => {
  const session = s("16:00", "17:45");
  it("follows the time of the session", () => {
    expect(defaultStep(session, at("10:00"))).toBe("plan");
    expect(defaultStep(session, at("15:14"))).toBe("plan");
    expect(defaultStep(session, at("15:15"))).toBe("attendance");
    expect(defaultStep(session, at("17:45"))).toBe("attendance");
    expect(defaultStep(session, at("17:46"))).toBe("finish");
  });
  it("shows the summary of a closed session and the plan of a cancelled one", () => {
    expect(defaultStep({ ...session, status: "completed" }, at("10:00"))).toBe("finish");
    expect(defaultStep({ ...session, status: "cancelled" }, at("16:30"))).toBe("plan");
  });
  it("recognises only real steps", () => {
    expect(isSessionStep("swim")).toBe(true);
    expect(isSessionStep("other")).toBe(false);
    expect(isSessionStep(undefined)).toBe(false);
  });
});

describe("currentSession", () => {
  it("covers a little before and after the session", () => {
    const list = [s("16:00", "17:45")];
    expect(currentSession(list, at("15:00"))).toBeNull();
    expect(currentSession(list, at("15:20"))?.phase).toBe("soon");
    expect(currentSession(list, at("16:00"))?.phase).toBe("live");
    expect(currentSession(list, at("18:30"))?.phase).toBe("ended");
    expect(currentSession(list, at("19:16"))).toBeNull();
  });
  it("prefers the running session over one that has just ended", () => {
    const first = s("14:00", "15:30");
    const second = s("16:00", "17:45");
    expect(currentSession([second, first], at("16:10"))?.session).toBe(second);
    expect(currentSession([first, second], at("15:40"))).toEqual({ session: second, phase: "soon" });
  });
  it("ignores closed and cancelled sessions", () => {
    expect(currentSession([s("16:00", "17:45", "completed"), s("16:00", "17:45", "cancelled")], at("16:30"))).toBeNull();
  });
});

describe("missingItems", () => {
  it("lists what the load figures need", () => {
    expect(missingItems({ unrecorded: 24, intensity: null, unrated: 0 })).toEqual(["attendance", "intensity"]);
    expect(missingItems({ unrecorded: 0, intensity: 6, unrated: 3 })).toEqual(["rpe"]);
    expect(missingItems({ unrecorded: 0, intensity: 6, unrated: 0 })).toEqual([]);
  });
});

describe("session times", () => {
  it("keeps the length when the start moves", () => {
    expect(shiftEnd("18:00", "19:45", "17:30")).toBe("19:15");
    expect(shiftEnd("11:00", "12:30", "09:15")).toBe("10:45");
  });
  it("uses 1 h 45 when there was no valid length, and stays within the day", () => {
    expect(shiftEnd("18:00", "17:00", "18:00")).toBe("19:45");
    expect(shiftEnd("18:00", "19:45", "23:00")).toBe("23:55");
    expect(shiftEnd("18:00", "19:45", "")).toBe("19:45");
  });
  it("measures the length", () => {
    expect(durationMinutes("18:00", "19:45")).toBe(105);
    expect(durationMinutes("18:00", "18:00")).toBeNull();
    expect(durationMinutes("", "18:00")).toBeNull();
  });
});

describe("suggestDefaults", () => {
  // 2026-12-28 is a Monday
  const recent = [
    { date: "2026-12-28", start: "11:00", end: "12:30", venue_id: null },
    { date: "2026-12-22", start: "17:30", end: "19:15", venue_id: "b" },
    { date: "2026-12-15", start: "07:00", end: "08:00", venue_id: "c" },
  ];
  it("repeats the latest session of the same weekday", () => {
    expect(suggestDefaults(recent, "2026-12-29", "a")).toEqual({ start_time: "17:30", end_time: "19:15", venue_id: "b" });
    expect(suggestDefaults(recent, "2027-01-04", "a")).toEqual({ start_time: "11:00", end_time: "12:30", venue_id: "a" });
  });
  it("falls back to 18:00 for 1 h 45 at the team's own pool", () => {
    expect(suggestDefaults(recent, "2026-12-31", "a")).toEqual({ start_time: "18:00", end_time: "19:45", venue_id: "a" });
  });
});
