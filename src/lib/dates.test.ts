import { describe, expect, it } from "vitest";
import { ageOn, athensToIso, athensWeek, isoToAthens, shiftDate } from "./dates";

describe("Athens time helpers", () => {
  it("keeps 18:00 local across the October DST change", () => {
    // EEST (UTC+3) before 25 Oct 2026, EET (UTC+2) after.
    expect(athensToIso("2026-10-23", "18:00")).toBe("2026-10-23T15:00:00.000Z");
    expect(athensToIso("2026-10-26", "18:00")).toBe("2026-10-26T16:00:00.000Z");
  });

  it("round-trips ISO instants to local date and time", () => {
    expect(isoToAthens("2026-12-02T16:30:00.000Z")).toEqual({ date: "2026-12-02", time: "18:30" });
    expect(isoToAthens("2026-12-31T22:30:00.000Z")).toEqual({ date: "2027-01-01", time: "00:30" });
  });

  it("builds Monday-to-Sunday weeks", () => {
    const w = athensWeek("2026-12-02"); // Wednesday
    expect(w.days[0]).toBe("2026-11-30");
    expect(w.days[6]).toBe("2026-12-06");
    expect(w.start).toBe("2026-11-29T22:00:00.000Z");
    expect(w.end).toBe("2026-12-06T22:00:00.000Z");
  });

  it("shifts dates by whole days", () => {
    expect(shiftDate("2026-12-28", 7)).toBe("2027-01-04");
    expect(shiftDate("2026-03-30", -7)).toBe("2026-03-23");
  });

  it("computes age on a given day", () => {
    expect(ageOn("2010-12-03", "2026-12-02")).toBe(15);
    expect(ageOn("2010-12-02", "2026-12-02")).toBe(16);
  });
});
