/**
 * Competition phases (the season targets of a team: tournaments and championship
 * phases with dates). Opponents are usually announced about a month before, so a
 * phase is shown in the schedule even before any match exists in it.
 */
import { daysBetween } from "@/features/periodization/domain/dates";

/** Default number of days before a phase starts when the dashboard reminder appears. */
export const DEFAULT_NOTICE_DAYS = 45;
export const MIN_NOTICE_DAYS = 1;
export const MAX_NOTICE_DAYS = 180;

export type Phase = {
  id: string;
  title: string;
  startsOn: string;
  endsOn: string;
  priority: string;
  /** matches of this team already entered within the phase dates */
  matchCount: number;
};

export type PhaseState = Phase & { daysToStart: number; ongoing: boolean };

/** Notice days from the club settings (organizations.settings.competition_notice_days). */
export function noticeDaysOf(settings: Record<string, unknown> | null | undefined): number {
  const v = settings?.competition_notice_days;
  return typeof v === "number" && Number.isInteger(v) && v >= MIN_NOTICE_DAYS && v <= MAX_NOTICE_DAYS ? v : DEFAULT_NOTICE_DAYS;
}

/** Phases that have not ended yet, soonest first, with days to start (0 or less = started). */
export function upcomingPhases(phases: Phase[], today: string): PhaseState[] {
  return phases
    .filter((p) => p.endsOn >= today)
    .map((p) => {
      const daysToStart = daysBetween(today, p.startsOn);
      return { ...p, daysToStart, ongoing: daysToStart <= 0 };
    })
    .sort((a, b) => a.startsOn.localeCompare(b.startsOn));
}

/** Phases within the reminder window: starting in `noticeDays` days or less, or in progress. */
export function phasesToNotice(phases: Phase[], today: string, noticeDays: number): PhaseState[] {
  return upcomingPhases(phases, today).filter((p) => p.daysToStart <= noticeDays);
}
