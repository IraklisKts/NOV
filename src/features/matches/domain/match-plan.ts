/**
 * Client-side mirror of public.validate_match_plan() for instant feedback while
 * the coach edits. The DATABASE is authoritative: finalisation re-validates
 * there. Keep the codes in sync with supabase/migrations/*_matches.sql.
 */

export type CompetitionRules = {
  roster_min: number;
  roster_max: number;
  field_players: number;
  cap_number_min: number;
  cap_number_max: number;
  goalkeeper_caps: number[];
  birth_year_from: number | null;
  birth_year_to: number | null;
};

export type PlanPlayer = {
  athleteId: string;
  name: string;
  dateOfBirth: string;
  status: "active" | "injured" | "inactive" | "left_club";
  capNumber: number | null;
  isStarter: boolean;
  isGoalkeeper: boolean;
};

export type PlanIssue = { code: string } & Record<string, string | number | number[] | null>;

export function validatePlan(players: PlanPlayer[], rules: CompetitionRules): { errors: PlanIssue[]; warnings: PlanIssue[] } {
  const errors: PlanIssue[] = [];
  const warnings: PlanIssue[] = [];
  const count = players.length;
  const starters = players.filter((p) => p.isStarter);
  const startingGk = starters.filter((p) => p.isGoalkeeper).length;
  const totalGk = players.filter((p) => p.isGoalkeeper).length;

  if (count < rules.roster_min) errors.push({ code: "roster_too_small", count, min: rules.roster_min });
  if (count > rules.roster_max) errors.push({ code: "roster_too_large", count, max: rules.roster_max });
  if (startingGk !== 1) errors.push({ code: "starting_goalkeeper_count", count: startingGk });
  if (starters.length - startingGk !== rules.field_players) {
    errors.push({ code: "starting_field_players_count", count: starters.length - startingGk, required: rules.field_players });
  }
  if (totalGk - startingGk === 0) warnings.push({ code: "no_reserve_goalkeeper" });

  const seenCaps = new Map<number, number>();
  for (const p of players) {
    if (p.capNumber == null) {
      errors.push({ code: "cap_missing", athlete: p.name });
    } else {
      seenCaps.set(p.capNumber, (seenCaps.get(p.capNumber) ?? 0) + 1);
      if (p.capNumber < rules.cap_number_min || p.capNumber > rules.cap_number_max) {
        errors.push({
          code: "cap_out_of_range",
          athlete: p.name,
          cap: p.capNumber,
          min: rules.cap_number_min,
          max: rules.cap_number_max,
        });
      } else if (p.isGoalkeeper && rules.goalkeeper_caps.length > 0 && !rules.goalkeeper_caps.includes(p.capNumber)) {
        warnings.push({
          code: "goalkeeper_cap_convention",
          athlete: p.name,
          cap: p.capNumber,
          caps: rules.goalkeeper_caps.join(", "),
        });
      }
    }
    if (p.status === "inactive" || p.status === "left_club") {
      errors.push({ code: "athlete_not_available", athlete: p.name, status: p.status });
    } else if (p.status === "injured") {
      warnings.push({ code: "athlete_injured", athlete: p.name });
    }
    const year = Number(p.dateOfBirth.slice(0, 4));
    if (
      (rules.birth_year_from != null && year < rules.birth_year_from) ||
      (rules.birth_year_to != null && year > rules.birth_year_to)
    ) {
      warnings.push({ code: "outside_birth_years", athlete: p.name, from: rules.birth_year_from, to: rules.birth_year_to });
    }
  }
  // Duplicate caps are also prevented by a unique constraint in the database.
  for (const [cap, n] of seenCaps) if (n > 1) errors.push({ code: "duplicate_cap", cap });

  return { errors, warnings };
}
