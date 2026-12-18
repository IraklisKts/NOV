import { describe, expect, it } from "vitest";
import { addDays, isoWeekday, mondayOf } from "./dates";
import { CONTENT_SPLIT, phaseOf, planTrack, ZONE_SPLIT, type Target } from "./plan";
import { ACTIVATION_MINUTES, RECOVERY_MINUTES, SESSION_MINUTES, planWeekSessions, type BlockKind } from "./week-template";
import { formatPace, formatZonePace, zonePace } from "./zones";

const ZONES = [
  { code: "Z1", paceRatioFast: 1.219, paceRatioSlow: null },
  { code: "Z2", paceRatioFast: 1.101, paceRatioSlow: 1.179 },
  { code: "Z3", paceRatioFast: 1.04, paceRatioSlow: 1.08 },
  { code: "Z4", paceRatioFast: 1, paceRatioSlow: 1 },
  { code: "Z5", paceRatioFast: null, paceRatioSlow: 0.9 },
];

describe("zones", () => {
  it("reproduces the club's pace table for a CSS pace of 1:22.5", () => {
    const css = 100 / 82.5;
    expect(ZONES.map((z) => formatZonePace(zonePace(css, z)))).toEqual([
      "> 1:40.6",
      "1:30.8 – 1:37.3",
      "1:25.8 – 1:29.1",
      "1:22.5",
      "< 1:14.3",
    ]);
  });
  it("formats paces", () => {
    expect(formatPace(59.96)).toBe("1:00.0");
    expect(formatPace(65.3)).toBe("1:05.3");
  });
});

describe("dates", () => {
  it("finds Mondays", () => {
    expect(mondayOf("2026-12-13")).toBe("2026-12-07");
    expect(isoWeekday("2026-12-07")).toBe(1);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("phases", () => {
  const kor: Target[] = [
    { startsOn: "2026-12-11", endsOn: "2026-12-13", priority: "B" },
    { startsOn: "2027-03-12", endsOn: "2027-03-14", priority: "A" },
  ];
  it("works back from each target", () => {
    expect(phaseOf("2026-12-07", kor).phase).toBe("competition");
    expect(phaseOf("2026-12-14", kor).phase).toBe("recovery");
    expect(phaseOf("2027-01-04", kor).phase).toBe("general_prep");
    expect(phaseOf("2027-01-25", kor).phase).toBe("specific_prep"); // 6 weeks out
    expect(phaseOf("2027-02-15", kor).phase).toBe("pre_competition"); // 3 weeks out (A)
    expect(phaseOf("2027-03-01", kor).phase).toBe("taper");
    expect(phaseOf("2027-03-08", kor).phase).toBe("competition");
  });
  it("B targets get a shorter run-in than A targets", () => {
    const b: Target[] = [{ startsOn: "2027-03-12", endsOn: "2027-03-14", priority: "B" }];
    expect(phaseOf("2027-02-15", b).phase).toBe("specific_prep");
    expect(phaseOf("2027-02-22", b).phase).toBe("pre_competition");
  });
  it("C targets do not change the phase", () => {
    const c: Target[] = [{ startsOn: "2027-01-09", endsOn: "2027-01-09", priority: "C" }];
    expect(phaseOf("2027-01-04", c).phase).toBe("general_prep");
  });
});

describe("planTrack", () => {
  const weeks = planTrack({
    from: "2027-01-04",
    to: "2027-03-14",
    targets: [{ startsOn: "2027-03-12", endsOn: "2027-03-14", priority: "A" }],
    profile: "u14",
  });
  it("covers every week and splits add up to 100", () => {
    expect(weeks).toHaveLength(10);
    for (const w of weeks) {
      expect(w.zones.reduce((a, b) => a + b, 0)).toBe(100);
      expect(Object.values(w.content).reduce((a, b) => a + b, 0)).toBe(100);
    }
  });
  it("waves the load 3:1 in preparation and drops it into the competition", () => {
    const first = weeks.slice(0, 4).map((w) => w.load);
    expect(first[0]).toBeLessThan(first[1]);
    expect(first[1]).toBeLessThan(first[2]);
    expect(first[3]).toBe(5);
    expect(weeks.at(-2)!.phase).toBe("taper");
    expect(weeks.at(-1)!.load).toBeLessThan(weeks.at(-2)!.load);
  });
  it("keeps the u14 rules: Z1+Z2 above 58 %, Z5 below 6 %", () => {
    for (const split of Object.values(ZONE_SPLIT.u14)) {
      expect(split[0] + split[1]).toBeGreaterThan(58);
      expect(split[4]).toBeLessThan(6);
    }
  });
  it("u16 keeps about half the volume aerobic", () => {
    expect(ZONE_SPLIT.u16.general_prep[0] + ZONE_SPLIT.u16.general_prep[1]).toBeGreaterThanOrEqual(50);
    expect(ZONE_SPLIT.u16.general_prep[3]).toBe(18);
  });
});

describe("planWeekSessions", () => {
  it("builds Monday–Saturday with doubles and fills the planned minutes", () => {
    const s = planWeekSessions({
      weekStart: "2027-01-11",
      primary: { phase: "general_prep", load: 7, content: CONTENT_SPLIT.general_prep, competitions: [] },
      secondary: { phase: "general_prep", competitions: [] },
      amDays: [1, 3, 5],
    });
    expect(s.filter((x) => x.slot === "pm")).toHaveLength(6);
    expect(s.filter((x) => x.slot === "am")).toHaveLength(3);
    expect(s.filter((x) => x.joint).map((x) => isoWeekday(x.date))).toEqual([4, 5, 6]);
    for (const x of s) expect(x.blocks.reduce((a, b) => a + b.minutes, 0)).toBe(x.minutes);
  });
  it("leaves competition days free, activates the day before, and loads the other group on joint days", () => {
    const s = planWeekSessions({
      weekStart: "2026-12-07",
      primary: {
        phase: "competition",
        load: 3,
        content: CONTENT_SPLIT.competition,
        competitions: [{ startsOn: "2026-12-11", endsOn: "2026-12-13" }],
      },
      secondary: { phase: "pre_competition", competitions: [] },
      amDays: [1, 3, 5],
    });
    const days = s.map((x) => isoWeekday(x.date));
    expect(days).not.toContain(5);
    expect(days).not.toContain(6);
    const thu = s.find((x) => isoWeekday(x.date) === 4)!;
    expect(thu.kind).toBe("activation");
    expect(s.some((x) => x.slot === "am")).toBe(false);
    const wed = s.find((x) => isoWeekday(x.date) === 3)!;
    expect(wed.blocks.some((b) => b.kind === "load_extra")).toBe(false); // not a joint day
  });
  it("follows the club structure: 1 h 45, swimming/technique first, then shooting, tactics and games", () => {
    const FIRST: BlockKind[] = ["swim_long", "swim_short", "technique"];
    const SECOND: BlockKind[] = ["shooting", "tactics_6v6", "special_situations", "counters", "game", "friendly"];
    for (const phase of ["general_prep", "specific_prep", "pre_competition", "taper", "recovery"] as const) {
      for (const load of [3, 6, 9]) {
        const s = planWeekSessions({
          weekStart: "2027-01-11",
          primary: { phase, load, content: CONTENT_SPLIT[phase], competitions: [] },
          amDays: [],
        });
        for (const x of s.filter((y) => y.slot === "pm")) {
          expect(x.minutes).toBe(SESSION_MINUTES);
          const kinds = x.blocks.map((b) => b.kind);
          expect(kinds[0]).toBe("warmup");
          expect(kinds.at(-1)).toBe("cooldown");
          const firstMinutes = x.blocks.filter((b) => FIRST.includes(b.kind)).reduce((a, b) => a + b.minutes, 0);
          expect(firstMinutes).toBeGreaterThanOrEqual(20);
          for (const b of x.blocks)
            if (b.kind !== "cooldown" && b.kind !== "warmup") expect(b.minutes).toBeGreaterThanOrEqual(10);
          const lastFirst = Math.max(...kinds.map((k, i) => (FIRST.includes(k) ? i : -1)));
          const firstSecond = kinds.findIndex((k) => SECOND.includes(k));
          if (firstSecond >= 0) expect(lastFirst).toBeLessThan(firstSecond);
        }
      }
    }
  });
  it("puts shooting in the second part on Tuesdays and Fridays", () => {
    const s = planWeekSessions({
      weekStart: "2027-01-11",
      primary: { phase: "specific_prep", load: 7, content: CONTENT_SPLIT.specific_prep, competitions: [] },
      amDays: [],
    });
    for (const dow of [2, 5]) {
      const kinds = s.find((x) => isoWeekday(x.date) === dow)!.blocks.map((b) => b.kind);
      expect(kinds).toContain("shooting");
    }
    expect(s.find((x) => isoWeekday(x.date) === 1)!.blocks.map((b) => b.kind)).not.toContain("shooting");
  });
  it("leaves match days free, with activation the day before and recovery the day after", () => {
    const s = planWeekSessions({
      weekStart: "2027-01-11",
      primary: {
        phase: "specific_prep",
        load: 7,
        content: CONTENT_SPLIT.specific_prep,
        competitions: [],
        matches: ["2027-01-13"],
      },
      amDays: [],
    });
    const byDow = (d: number) => s.find((x) => isoWeekday(x.date) === d);
    expect(byDow(3)).toBeUndefined();
    expect(byDow(2)!.kind).toBe("activation");
    expect(byDow(2)!.minutes).toBe(ACTIVATION_MINUTES);
    expect(byDow(4)!.focus).toContain("recovery");
    expect(byDow(4)!.minutes).toBe(RECOVERY_MINUTES);
    expect(byDow(5)!.minutes).toBe(SESSION_MINUTES);
    for (const x of s) expect(x.blocks.reduce((a, b) => a + b.minutes, 0)).toBe(x.minutes);
  });
  it("gives the tapering group an individual block when the other loads", () => {
    const s = planWeekSessions({
      weekStart: "2027-03-01",
      primary: { phase: "taper", load: 4, content: CONTENT_SPLIT.taper, competitions: [] },
      secondary: { phase: "specific_prep", competitions: [] },
      amDays: [],
    });
    const thu = s.find((x) => isoWeekday(x.date) === 4)!;
    expect(thu.blocks.some((b) => b.kind === "load_extra")).toBe(true);
    expect(thu.blocks.reduce((a, b) => a + b.minutes, 0)).toBe(thu.minutes);
  });
});
