import { athensToday, athensWeek, shiftDate } from "@/lib/dates";

/**
 * Monday (YYYY-MM-DD, Athens) of the week `weeks` after the current one.
 *
 * The seed marks past sessions as completed, so a fixed date stops working once
 * the calendar passes it: use this for every week that has to be in the future.
 * The seeded training series always reaches at least ten weeks ahead.
 *
 * Weeks in use, so the specs don't disturb each other:
 *  - 0–1: the next three sessions have a seeded plan (session mode, training-plus)
 *  - 2: planner · 3: attached plays · 4: new session and copied week · 8: its copy
 */
export function mondayIn(weeks: number): string {
  return shiftDate(athensWeek(athensToday()).days[0], 7 * weeks);
}
