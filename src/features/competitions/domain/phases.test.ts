import { describe, expect, it } from "vitest";
import { DEFAULT_NOTICE_DAYS, noticeDaysOf, phasesToNotice, upcomingPhases, type Phase } from "./phases";

const phase = (id: string, startsOn: string, endsOn: string, matchCount = 0): Phase => ({
  id,
  title: id,
  startsOn,
  endsOn,
  priority: "A",
  matchCount,
});
const phases = [
  phase("past", "2026-11-01", "2026-11-03"),
  phase("now", "2026-12-17", "2026-12-20", 2),
  phase("soon", "2027-01-22", "2027-01-24"),
  phase("later", "2027-03-12", "2027-03-14"),
];

describe("competition phases", () => {
  it("lists phases that have not ended, soonest first, with days to start", () => {
    const r = upcomingPhases(phases, "2026-12-18");
    expect(r.map((p) => [p.id, p.daysToStart, p.ongoing])).toEqual([
      ["now", -1, true],
      ["soon", 35, false],
      ["later", 84, false],
    ]);
  });

  it("reminds from the notice window on, and while a phase is in progress", () => {
    expect(phasesToNotice(phases, "2026-12-18", 45).map((p) => p.id)).toEqual(["now", "soon"]);
    expect(phasesToNotice(phases, "2026-12-18", 30).map((p) => p.id)).toEqual(["now"]);
    expect(phasesToNotice(phases, "2027-01-26", 45).map((p) => p.id)).toEqual(["later"]);
  });

  it("reads the notice days from the club settings, with a safe default", () => {
    expect(noticeDaysOf({ competition_notice_days: 30 })).toBe(30);
    expect(noticeDaysOf({ competition_notice_days: 0 })).toBe(DEFAULT_NOTICE_DAYS);
    expect(noticeDaysOf({ competition_notice_days: "30" })).toBe(DEFAULT_NOTICE_DAYS);
    expect(noticeDaysOf(null)).toBe(DEFAULT_NOTICE_DAYS);
  });
});
