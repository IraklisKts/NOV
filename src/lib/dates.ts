import { TZDate } from "@date-fns/tz";
import { addDays, startOfWeek } from "date-fns";
import { TIME_ZONE } from "@/i18n/config";

/** Converts a local Athens date ("2026-12-02") and time ("18:00") to an ISO instant. */
export function athensToIso(date: string, time: string): string {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  // TZDate#toISOString keeps the zone offset; normalise to UTC ("Z").
  return new Date(new TZDate(y, m - 1, d, hh, mm, 0, TIME_ZONE).getTime()).toISOString();
}

/** Splits an ISO instant into Athens-local date and time strings for form inputs. */
export function isoToAthens(iso: string): { date: string; time: string } {
  const t = new TZDate(iso, TIME_ZONE);
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    date: `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`,
    time: `${pad(t.getHours())}:${pad(t.getMinutes())}`,
  };
}

/** Today's date in Athens as YYYY-MM-DD. */
export function athensToday(): string {
  return isoToAthens(new Date().toISOString()).date;
}

/** Monday 00:00 (Athens) of the week containing `date` (YYYY-MM-DD), plus the 7 day strings. */
export function athensWeek(date: string): { start: string; end: string; days: string[] } {
  const [y, m, d] = date.split("-").map(Number);
  const local = new TZDate(y, m - 1, d, 12, 0, 0, TIME_ZONE);
  const monday = startOfWeek(local, { weekStartsOn: 1 });
  const days = Array.from({ length: 7 }, (_, i) => isoToAthens(addDays(monday, i).toISOString()).date);
  return {
    start: athensToIso(days[0], "00:00"),
    end: athensToIso(isoToAthens(addDays(monday, 7).toISOString()).date, "00:00"),
    days,
  };
}

export function shiftDate(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return isoToAthens(addDays(new TZDate(y, m - 1, d, 12, 0, 0, TIME_ZONE), days).toISOString()).date;
}

export function ageOn(dateOfBirth: string, on: string = athensToday()): number {
  const [by, bm, bd] = dateOfBirth.split("-").map(Number);
  const [y, m, d] = on.split("-").map(Number);
  return y - by - (m < bm || (m === bm && d < bd) ? 1 : 0);
}
