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
  openSessions: [],
  pastMatches: [],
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

  it("reminds about sessions that were never closed, newest first, older ones together", () => {
    const open = (id: string, day: string, recorded: number, intensity: number | null) => ({
      id,
      starts_at: `2026-12-${day}T16:00:00Z`,
      date: `2026-12-${day}`,
      recorded,
      intensity,
    });
    const alerts = buildAlerts({
      ...base,
      openSessions: [open("a", "20", 0, null), open("d", "27", 24, 6), open("b", "22", 0, 5), open("c", "24", 20, null)],
    });
    expect(alerts).toEqual([
      { kind: "sessionClose", href: "/training/d?step=finish", startsAt: "2026-12-27T16:00:00Z", missing: [] },
      { kind: "sessionClose", href: "/training/c?step=finish", startsAt: "2026-12-24T16:00:00Z", missing: ["intensity"] },
      { kind: "sessionClose", href: "/training/b?step=finish", startsAt: "2026-12-22T16:00:00Z", missing: ["attendance"] },
      { kind: "sessionCloseOlder", href: "/training?week=2026-12-20", count: 1 },
    ]);
  });

  it("reminds about matches without a result", () => {
    expect(buildAlerts({ ...base, pastMatches: [{ id: "m", starts_at: "x", opponent: "O" }] })).toEqual([
      { kind: "matchResult", href: "/matches/m", startsAt: "x", opponent: "O" },
    ]);
  });
});
