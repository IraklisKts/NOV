import { missingItems, type MissingItem } from "@/features/training/domain/session-flow";

/**
 * Coach to-do alerts on the dashboard. Pure rules over data the caller has
 * already loaded with the user's session (so RLS applies). Thresholds come
 * from the feature that owns them (attendance, load).
 */
export type Alert =
  | { kind: "absences"; href: string; name: string; count: number }
  | { kind: "loadSpike"; href: string; pct: number }
  | { kind: "ergoMissing"; href: string; date: string; title: string | null }
  | { kind: "matchPlan"; href: string; startsAt: string; opponent: string; hasDraft: boolean }
  | { kind: "sessionPlan"; href: string; startsAt: string }
  | { kind: "sessionClose"; href: string; startsAt: string; missing: MissingItem[] }
  | { kind: "sessionCloseOlder"; href: string; count: number }
  | { kind: "matchResult"; href: string; startsAt: string; opponent: string }
  | { kind: "overload"; href: string; name: string; danger: boolean; ratio: number | null; hardSessions: number };

export type AlertInput = {
  /** athletes with their current run of unexcused absences */
  absentRuns: { id: string; name: string; run: number }[];
  absentThreshold: number;
  /** planned load change of this week vs last (0.3 = +30 %), null when unknown */
  loadChange: number | null;
  loadThreshold: number;
  /** past testing days of the last weeks */
  ergoSessions: { id: string; test_date: string; title: string | null; testCount: number; resultCount: number }[];
  /** scheduled matches in the alert window */
  matches: { id: string; starts_at: string; opponent: string; planStatuses: string[] }[];
  /** athletes whose recent load is flagged (from attendance × effort) */
  overloads: { id: string; name: string; level: "danger" | "warning"; ratio: number | null; hard7: number; reasons: string[] }[];
  /** scheduled sessions in the alert window */
  sessions: { id: string; starts_at: string; blockCount: number; objectives: string | null }[];
  /** sessions of the last days that ended but were never closed, any order */
  openSessions: { id: string; starts_at: string; date: string; recorded: number; intensity: number | null }[];
  /** past matches still marked as scheduled */
  pastMatches: { id: string; starts_at: string; opponent: string }[];
};

/** Open sessions listed one by one; older ones share a single line. */
const MAX_OPEN_SESSIONS = 3;

const ORDER: Alert["kind"][] = [
  "matchPlan",
  "sessionClose",
  "sessionCloseOlder",
  "matchResult",
  "overload",
  "absences",
  "ergoMissing",
  "loadSpike",
  "sessionPlan",
];

export function buildAlerts(i: AlertInput): Alert[] {
  const out: Alert[] = [];
  for (const a of i.absentRuns) {
    if (a.run >= i.absentThreshold) out.push({ kind: "absences", href: `/athletes/${a.id}`, name: a.name, count: a.run });
  }
  for (const o of i.overloads) {
    out.push({
      kind: "overload",
      href: "/training/load#athletes",
      name: o.name,
      danger: o.level === "danger",
      ratio: o.reasons.includes("ratio") ? o.ratio : null,
      hardSessions: o.reasons.includes("hardSessions") ? o.hard7 : 0,
    });
  }
  if (i.loadChange != null && i.loadChange > i.loadThreshold) {
    out.push({ kind: "loadSpike", href: "/training/load", pct: Math.round(i.loadChange * 100) });
  }
  for (const s of i.ergoSessions) {
    if (s.testCount > 0 && s.resultCount === 0) {
      out.push({ kind: "ergoMissing", href: `/ergometrics/${s.id}`, date: s.test_date, title: s.title });
    }
  }
  for (const m of i.matches) {
    if (!m.planStatuses.includes("final")) {
      out.push({
        kind: "matchPlan",
        href: `/matches/${m.id}/prepare`,
        startsAt: m.starts_at,
        opponent: m.opponent,
        hasDraft: m.planStatuses.length > 0,
      });
    }
  }
  for (const s of i.sessions) {
    if (s.blockCount === 0 && !s.objectives?.trim()) {
      out.push({ kind: "sessionPlan", href: `/training/${s.id}`, startsAt: s.starts_at });
    }
  }
  const open = [...i.openSessions].sort((a, b) => b.starts_at.localeCompare(a.starts_at));
  for (const s of open.slice(0, MAX_OPEN_SESSIONS)) {
    out.push({
      kind: "sessionClose",
      href: `/training/${s.id}?step=finish`,
      startsAt: s.starts_at,
      missing: missingItems({ unrecorded: s.recorded === 0 ? 1 : 0, intensity: s.intensity, unrated: 0 }),
    });
  }
  const older = open.slice(MAX_OPEN_SESSIONS);
  if (older.length > 0) {
    out.push({ kind: "sessionCloseOlder", href: `/training?week=${older[0].date}`, count: older.length });
  }
  for (const m of i.pastMatches) {
    out.push({ kind: "matchResult", href: `/matches/${m.id}`, startsAt: m.starts_at, opponent: m.opponent });
  }
  return out.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
}
