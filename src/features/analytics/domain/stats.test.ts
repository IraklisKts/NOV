import { describe, expect, it } from "vitest";
import { liveScore, playerStats, ratio, teamStats, type StatEvent } from "./stats";

const base = {
  match_id: "m1",
  period: 1,
  voided_at: null,
  actor_athlete_id: null,
  secondary_athlete_id: null,
  goalkeeper_athlete_id: null,
  shot_outcome: null,
  situation: null,
} as const;
const e = (over: Partial<StatEvent>): StatEvent => ({ ...base, side: "own", type: "shot", ...over }) as StatEvent;

const A = "athlete-a";
const B = "athlete-b";
const GK = "gk";

const events: StatEvent[] = [
  e({ actor_athlete_id: A, shot_outcome: "goal", secondary_athlete_id: B, situation: "even" }),
  e({ actor_athlete_id: A, shot_outcome: "goal", situation: "man_up" }),
  e({ actor_athlete_id: A, shot_outcome: "saved" }),
  e({ actor_athlete_id: A, shot_outcome: "missed", period: 2 }),
  e({ actor_athlete_id: A, shot_outcome: "goal", situation: "penalty", period: 2 }),
  e({ actor_athlete_id: A, shot_outcome: "saved", situation: "penalty", period: 3 }),
  e({ actor_athlete_id: B, shot_outcome: "goal", situation: "counterattack", period: 3 }),
  e({ actor_athlete_id: B, shot_outcome: "goal", voided_at: "2026-01-01" }), // voided
  e({ actor_athlete_id: B, shot_outcome: "goal", period: 9 }), // shoot-out
  e({ type: "steal", actor_athlete_id: B }),
  e({ type: "turnover", actor_athlete_id: A }),
  e({ type: "exclusion", actor_athlete_id: B }), // NOV player excluded → man-down situation
  e({ side: "opponent", type: "exclusion", secondary_athlete_id: A }), // A drew an exclusion → man-up
  e({ side: "opponent", type: "exclusion", secondary_athlete_id: A }),
  e({ side: "opponent", type: "penalty_foul", secondary_athlete_id: B }),
  e({ side: "opponent", type: "shot", shot_outcome: "goal", goalkeeper_athlete_id: GK, situation: "man_down" }),
  e({ side: "opponent", type: "shot", shot_outcome: "saved", goalkeeper_athlete_id: GK }),
  e({ side: "opponent", type: "shot", shot_outcome: "saved", goalkeeper_athlete_id: GK }),
  e({ side: "opponent", type: "shot", shot_outcome: "missed", goalkeeper_athlete_id: GK }),
  e({ side: "opponent", type: "shot", shot_outcome: "blocked", goalkeeper_athlete_id: GK, secondary_athlete_id: B }),
  e({ side: "opponent", type: "shot", shot_outcome: "saved", goalkeeper_athlete_id: GK, situation: "penalty" }),
];
const rosters = [
  { match_id: "m1", athlete_id: A, is_goalkeeper: false },
  { match_id: "m1", athlete_id: B, is_goalkeeper: false },
  { match_id: "m1", athlete_id: GK, is_goalkeeper: true },
];

describe("ratio", () => {
  it("is null (not 0) when the denominator is 0", () => {
    expect(ratio(0, 0)).toEqual({ num: 0, den: 0, rate: null });
    expect(ratio(1, 4).rate).toBe(0.25);
  });
});

describe("playerStats", () => {
  const { players, goalkeepers } = playerStats(events, rosters);
  const a = players.find((p) => p.athleteId === A)!;
  const b = players.find((p) => p.athleteId === B)!;

  it("counts shooting including penalties, excluding voided and shoot-out", () => {
    expect(a).toMatchObject({ games: 1, goals: 3, shots: 6, shotsOnTarget: 5, turnovers: 1, exclusionsEarned: 2 });
    expect(a.shooting).toEqual({ num: 3, den: 6, rate: 0.5 });
    expect(a.penalties).toEqual({ num: 1, den: 2, rate: 0.5 });
    expect(b).toMatchObject({ goals: 1, shots: 1, assists: 1, steals: 1, exclusions: 1, penaltiesEarned: 1, blocks: 1 });
  });

  it("computes save % on field shots on target; penalties separately", () => {
    const g = goalkeepers.find((x) => x.athleteId === GK)!;
    expect(g).toMatchObject({ games: 1, shotsFaced: 3, saves: 2, goalsConceded: 1, penaltiesFaced: 1, penaltySaves: 1 });
    expect(g.savePct.rate).toBeCloseTo(2 / 3);
  });
});

describe("teamStats", () => {
  const t = teamStats(events, ["m1"]);
  it("summarises goals, periods and special situations", () => {
    expect(t).toMatchObject({
      matches: 1,
      goalsFor: 4,
      goalsAgainst: 1,
      counterattackGoals: 1,
      steals: 1,
      turnovers: 1,
      exclusionsCommitted: 1,
      exclusionsEarned: 2,
    });
    expect(t.goalsByPeriod).toEqual([
      { period: 1, own: 2, opp: 1 },
      { period: 2, own: 1, opp: 0 },
      { period: 3, own: 1, opp: 0 },
    ]);
    expect(t.shooting).toEqual({ num: 4, den: 7, rate: 4 / 7 });
    expect(t.manUp).toEqual({ num: 1, den: 2, rate: 0.5 });
    expect(t.manDown).toEqual({ situations: 1, conceded: 1, efficiency: 0 });
    expect(t.penalties).toEqual({ num: 1, den: 2, rate: 0.5 });
  });
});

describe("liveScore", () => {
  it("ignores voided goals and the shoot-out", () => {
    expect(liveScore(events)).toEqual({ own: 4, opp: 1 });
  });
});
