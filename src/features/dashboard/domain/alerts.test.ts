import { describe, expect, it } from "vitest";
import { buildAlerts, type AlertInput } from "./alerts";

const base: AlertInput = {
  absentRuns: [],
  absentThreshold: 3,
  loadChange: null,
  loadThreshold: 0.3,
  ergoSessions: [],
  matches: [],
  sessions: [],
  overloads: [],
};

describe("buildAlerts", () => {
  it("is empty when everything is in order", () => {
    expect(
      buildAlerts({
        ...base,
        absentRuns: [{ id: "a", name: "A", run: 2 }],
        loadChange: 0.3,
        ergoSessions: [{ id: "e", test_date: "2026-11-24", title: null, testCount: 3, resultCount: 10 }],
        matches: [{ id: "m", starts_at: "x", opponent: "O", planStatuses: ["draft", "final"] }],
        sessions: [{ id: "s", starts_at: "x", blockCount: 2, objectives: null }],
      }),
    ).toEqual([]);
  });

  it("flags each rule and orders by urgency", () => {
    const alerts = buildAlerts({
      ...base,
      absentRuns: [{ id: "a", name: "A", run: 3 }],
      loadChange: 0.31,
      ergoSessions: [{ id: "e", test_date: "2026-11-24", title: "T", testCount: 3, resultCount: 0 }],
      matches: [{ id: "m", starts_at: "x", opponent: "O", planStatuses: ["draft"] }],
      sessions: [{ id: "s", starts_at: "x", blockCount: 0, objectives: "  " }],
    });
    expect(alerts.map((a) => a.kind)).toEqual(["matchPlan", "absences", "ergoMissing", "loadSpike", "sessionPlan"]);
    expect(alerts[0]).toMatchObject({ hasDraft: true, href: "/matches/m/prepare" });
    expect(alerts[3]).toMatchObject({ pct: 31 });
  });

  it("lists overloaded athletes right after match plans", () => {
    const alerts = buildAlerts({
      ...base,
      absentRuns: [{ id: "a", name: "A", run: 3 }],
      overloads: [{ id: "o", name: "O", level: "danger", ratio: 1.62, hard7: 1, reasons: ["ratio"] }],
    });
    expect(alerts.map((a) => a.kind)).toEqual(["overload", "absences"]);
    expect(alerts[0]).toMatchObject({ danger: true, ratio: 1.62, hardSessions: 0, href: "/training/load#athletes" });
  });

  it("treats objectives as a plan and ignores empty testing days", () => {
    const alerts = buildAlerts({
      ...base,
      ergoSessions: [{ id: "e", test_date: "2026-11-24", title: null, testCount: 0, resultCount: 0 }],
      matches: [{ id: "m", starts_at: "x", opponent: "O", planStatuses: [] }],
      sessions: [{ id: "s", starts_at: "x", blockCount: 0, objectives: "Counter-attack" }],
    });
    expect(alerts).toEqual([{ kind: "matchPlan", href: "/matches/m/prepare", startsAt: "x", opponent: "O", hasDraft: false }]);
  });
});
