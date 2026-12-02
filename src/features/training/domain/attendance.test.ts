import { describe, expect, it } from "vitest";
import { attendanceRate } from "./attendance";

describe("attendanceRate", () => {
  it("counts present and late as attended, over all recorded statuses", () => {
    const r = attendanceRate({ present: 6, late: 2, absent: 1, excused: 1 });
    expect(r).toMatchObject({ attended: 8, total: 10, rate: 0.8 });
    expect(r.adjustedRate).toBeCloseTo(8 / 9);
  });

  it("returns null (not 0%) when nothing is recorded", () => {
    expect(attendanceRate({ present: 0, late: 0, absent: 0, excused: 0 })).toMatchObject({ rate: null, adjustedRate: null });
  });

  it("adjusted rate is null when every absence was excused and nothing else recorded", () => {
    expect(attendanceRate({ present: 0, late: 0, absent: 0, excused: 3 })).toMatchObject({ rate: 0, adjustedRate: null });
  });
});
