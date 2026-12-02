import { describe, expect, it } from "vitest";
import { validatePlan, type CompetitionRules, type PlanPlayer } from "./match-plan";

const rules: CompetitionRules = {
  roster_min: 7,
  roster_max: 13,
  field_players: 6,
  cap_number_min: 1,
  cap_number_max: 15,
  goalkeeper_caps: [1, 13],
  birth_year_from: 2009,
  birth_year_to: 2011,
};

const player = (i: number, over: Partial<PlanPlayer> = {}): PlanPlayer => ({
  athleteId: `a${i}`,
  name: `P${i}`,
  dateOfBirth: "2010-05-01",
  status: "active",
  capNumber: i,
  isStarter: false,
  isGoalkeeper: false,
  ...over,
});

const validPlan = (): PlanPlayer[] => [
  player(1, { isStarter: true, isGoalkeeper: true }),
  ...[2, 3, 4, 5, 6, 7].map((i) => player(i, { isStarter: true })),
  player(13, { isGoalkeeper: true }),
];

const codes = (issues: { code: string }[]) => issues.map((i) => i.code);

describe("validatePlan", () => {
  it("accepts 1 GK + 6 field starters with a reserve goalkeeper", () => {
    const r = validatePlan(validPlan(), rules);
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
  });

  it("requires exactly one starting goalkeeper", () => {
    const plan = validPlan().map((p) => (p.athleteId === "a13" ? { ...p, isStarter: true } : p));
    expect(codes(validatePlan(plan, rules).errors)).toContain("starting_goalkeeper_count");
  });

  it("requires the competition's number of field players", () => {
    const plan = validPlan().map((p) => (p.athleteId === "a7" ? { ...p, isStarter: false } : p));
    const r = validatePlan(plan, rules);
    expect(r.errors).toContainEqual({ code: "starting_field_players_count", count: 5, required: 6 });
  });

  it("uses the competition roster limits, not a hardcoded size", () => {
    expect(codes(validatePlan(validPlan(), { ...rules, roster_max: 7 }).errors)).toContain("roster_too_large");
    expect(codes(validatePlan(validPlan(), { ...rules, roster_min: 10 }).errors)).toContain("roster_too_small");
    expect(validatePlan(validPlan(), { ...rules, roster_max: 8 }).errors).toEqual([]);
  });

  it("supports competitions with fewer field players (e.g. youth formats)", () => {
    const plan = validPlan().map((p) => (p.athleteId === "a7" ? { ...p, isStarter: false } : p));
    expect(validatePlan(plan, { ...rules, field_players: 5 }).errors).toEqual([]);
  });

  it("flags missing, out-of-range and duplicate caps", () => {
    const plan = validPlan();
    plan[1] = { ...plan[1], capNumber: null };
    plan[2] = { ...plan[2], capNumber: 20 };
    plan[3] = { ...plan[3], capNumber: 5 };
    const c = codes(validatePlan(plan, rules).errors);
    expect(c).toEqual(expect.arrayContaining(["cap_missing", "cap_out_of_range", "duplicate_cap"]));
  });

  it("warns (does not block) on goalkeeper cap convention, injury and birth years", () => {
    const plan = validPlan();
    plan[0] = { ...plan[0], capNumber: 9 };
    plan[1] = { ...plan[1], status: "injured", dateOfBirth: "2008-01-01" };
    const r = validatePlan(plan, rules);
    expect(r.errors).toEqual([]);
    expect(codes(r.warnings)).toEqual(
      expect.arrayContaining(["goalkeeper_cap_convention", "athlete_injured", "outside_birth_years"]),
    );
  });

  it("blocks athletes who left the club or are inactive", () => {
    const plan = validPlan();
    plan[2] = { ...plan[2], status: "left_club" };
    expect(codes(validatePlan(plan, rules).errors)).toContain("athlete_not_available");
  });

  it("warns when there is no reserve goalkeeper", () => {
    const plan = validPlan().filter((p) => p.athleteId !== "a13");
    expect(codes(validatePlan(plan, rules).warnings)).toContain("no_reserve_goalkeeper");
  });
});
