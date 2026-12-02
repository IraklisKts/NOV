/**
 * Match statistics — formulas from docs/03-database.md §8.
 *
 * Conventions
 *  - Only VERIFIED matches are passed in (the caller filters).
 *  - Voided events are ignored.
 *  - Period 9 = penalty shoot-out: excluded from all statistics.
 *  - `situation` is always recorded from NOV's point of view:
 *      own goal + man_up      → NOV scored with a player advantage (6v5)
 *      opponent goal + man_down → opponent scored while NOV was a player down
 *  - An opponent `exclusion` = NOV earned a man-up (secondary athlete = who drew it).
 *  - A NOV `exclusion` = NOV player excluded (actor).
 *  - Every rate is { num, den, rate } with rate = null when den = 0 (never "0%").
 */

export type StatEvent = {
  match_id: string;
  period: number;
  side: "own" | "opponent";
  type: "shot" | "steal" | "turnover" | "exclusion" | "penalty_foul" | "timeout" | "substitution" | "goalkeeper_change";
  actor_athlete_id: string | null;
  secondary_athlete_id: string | null;
  goalkeeper_athlete_id: string | null;
  shot_outcome: "goal" | "saved" | "missed" | "blocked" | "post" | null;
  situation: "even" | "man_up" | "man_down" | "counterattack" | "penalty" | null;
  location_x?: number | null;
  location_y?: number | null;
  voided_at: string | null;
};

export type Ratio = { num: number; den: number; rate: number | null };
export const ratio = (num: number, den: number): Ratio => ({ num, den, rate: den === 0 ? null : num / den });

const SHOOTOUT = 9;
const counted = (e: StatEvent) => !e.voided_at && e.period !== SHOOTOUT;
const onTarget = (e: StatEvent) => e.shot_outcome === "goal" || e.shot_outcome === "saved";

export type PlayerStats = {
  athleteId: string;
  games: number;
  goals: number;
  shots: number;
  shotsOnTarget: number;
  shooting: Ratio;
  assists: number;
  steals: number;
  turnovers: number;
  blocks: number;
  exclusions: number;
  exclusionsEarned: number;
  penaltiesEarned: number;
  penalties: Ratio;
};

export type GoalkeeperStats = {
  athleteId: string;
  games: number;
  shotsFaced: number;
  saves: number;
  goalsConceded: number;
  savePct: Ratio;
  penaltiesFaced: number;
  penaltySaves: number;
};

/**
 * Per-athlete totals.
 * @param rosters athlete ids on each verified match roster (games played; GK games = listed as goalkeeper)
 */
export function playerStats(
  events: StatEvent[],
  rosters: { match_id: string; athlete_id: string; is_goalkeeper: boolean }[],
): { players: PlayerStats[]; goalkeepers: GoalkeeperStats[] } {
  const ev = events.filter(counted);
  const ids = new Set(rosters.map((r) => r.athlete_id));
  const players: PlayerStats[] = [];
  const goalkeepers: GoalkeeperStats[] = [];

  for (const id of ids) {
    const own = ev.filter((e) => e.side === "own");
    const opp = ev.filter((e) => e.side === "opponent");
    const shots = own.filter((e) => e.type === "shot" && e.actor_athlete_id === id);
    const fieldShots = shots.filter((e) => e.situation !== "penalty");
    const penaltyShots = shots.filter((e) => e.situation === "penalty");
    const goals = shots.filter((e) => e.shot_outcome === "goal").length;
    players.push({
      athleteId: id,
      games: rosters.filter((r) => r.athlete_id === id).length,
      goals,
      shots: shots.length,
      shotsOnTarget: shots.filter(onTarget).length,
      shooting: ratio(goals, shots.length),
      assists: own.filter((e) => e.type === "shot" && e.shot_outcome === "goal" && e.secondary_athlete_id === id).length,
      steals: own.filter((e) => e.type === "steal" && e.actor_athlete_id === id).length,
      turnovers: own.filter((e) => e.type === "turnover" && e.actor_athlete_id === id).length,
      blocks: opp.filter((e) => e.type === "shot" && e.shot_outcome === "blocked" && e.secondary_athlete_id === id).length,
      exclusions: own.filter((e) => e.type === "exclusion" && e.actor_athlete_id === id).length,
      exclusionsEarned: opp.filter((e) => e.type === "exclusion" && e.secondary_athlete_id === id).length,
      penaltiesEarned: opp.filter((e) => e.type === "penalty_foul" && e.secondary_athlete_id === id).length,
      penalties: ratio(penaltyShots.filter((e) => e.shot_outcome === "goal").length, penaltyShots.length),
    });
    void fieldShots;

    const gkGames = rosters.filter((r) => r.athlete_id === id && r.is_goalkeeper).length;
    const faced = opp.filter((e) => e.type === "shot" && e.goalkeeper_athlete_id === id);
    if (gkGames > 0 || faced.length > 0) {
      const field = faced.filter((e) => e.situation !== "penalty" && onTarget(e));
      const pens = faced.filter((e) => e.situation === "penalty" && onTarget(e));
      const saves = field.filter((e) => e.shot_outcome === "saved").length;
      const conceded = field.filter((e) => e.shot_outcome === "goal").length;
      goalkeepers.push({
        athleteId: id,
        games: gkGames,
        shotsFaced: field.length,
        saves,
        goalsConceded: conceded,
        savePct: ratio(saves, saves + conceded),
        penaltiesFaced: pens.length,
        penaltySaves: pens.filter((e) => e.shot_outcome === "saved").length,
      });
    }
  }
  return { players, goalkeepers };
}

export type TeamStats = {
  matches: number;
  goalsFor: number;
  goalsAgainst: number;
  goalsByPeriod: { period: number; own: number; opp: number }[];
  shooting: Ratio;
  manUp: Ratio;
  manDown: { situations: number; conceded: number; efficiency: number | null };
  counterattackGoals: number;
  penalties: Ratio;
  steals: number;
  turnovers: number;
  exclusionsCommitted: number;
  exclusionsEarned: number;
};

export function teamStats(events: StatEvent[], matchIds: string[]): TeamStats {
  const ev = events.filter(counted);
  const own = ev.filter((e) => e.side === "own");
  const opp = ev.filter((e) => e.side === "opponent");
  const ownShots = own.filter((e) => e.type === "shot");
  const ownGoals = ownShots.filter((e) => e.shot_outcome === "goal");
  const oppGoals = opp.filter((e) => e.type === "shot" && e.shot_outcome === "goal");
  const periods = [...new Set(ev.map((e) => e.period))].sort((a, b) => a - b);
  const penaltyShots = ownShots.filter((e) => e.situation === "penalty");
  const ownExclusions = own.filter((e) => e.type === "exclusion").length;
  const manDownConceded = oppGoals.filter((e) => e.situation === "man_down").length;

  return {
    matches: matchIds.length,
    goalsFor: ownGoals.length,
    goalsAgainst: oppGoals.length,
    goalsByPeriod: periods.map((p) => ({
      period: p,
      own: ownGoals.filter((e) => e.period === p).length,
      opp: oppGoals.filter((e) => e.period === p).length,
    })),
    shooting: ratio(ownGoals.length, ownShots.length),
    // Man-up opportunities = exclusions committed by the opponent.
    manUp: ratio(ownGoals.filter((e) => e.situation === "man_up").length, opp.filter((e) => e.type === "exclusion").length),
    // Man-down efficiency = 1 − goals conceded while a player down / own exclusions.
    manDown: {
      situations: ownExclusions,
      conceded: manDownConceded,
      efficiency: ownExclusions === 0 ? null : 1 - manDownConceded / ownExclusions,
    },
    counterattackGoals: ownGoals.filter((e) => e.situation === "counterattack").length,
    penalties: ratio(penaltyShots.filter((e) => e.shot_outcome === "goal").length, penaltyShots.length),
    steals: own.filter((e) => e.type === "steal").length,
    turnovers: own.filter((e) => e.type === "turnover").length,
    exclusionsCommitted: ownExclusions,
    exclusionsEarned: opp.filter((e) => e.type === "exclusion").length,
  };
}

/** Live score from the event log (regular time + overtime, voided ignored). */
export function liveScore(events: Pick<StatEvent, "side" | "type" | "shot_outcome" | "period" | "voided_at">[]) {
  const goals = events.filter((e) => !e.voided_at && e.type === "shot" && e.shot_outcome === "goal" && e.period !== SHOOTOUT);
  return { own: goals.filter((e) => e.side === "own").length, opp: goals.filter((e) => e.side === "opponent").length };
}
