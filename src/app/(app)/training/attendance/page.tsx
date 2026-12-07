import { TrainingTabs } from "@/features/training/components/training-tabs";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { AlertTriangle, Flame } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert, Card, CardTitle, CapToken, EmptyState, PageHeader, StatCard, Table, Td, Th } from "@/components/ui/display";
import { Input } from "@/components/ui/form-controls";
import { getUserContext } from "@/lib/auth/context";
import { athensToIso, athensToday, isoToAthens, shiftDate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { getAttendanceReport } from "@/features/training/server/queries";
import { ABSENT_ALERT, summarise, type Mark } from "@/features/training/domain/attendance-report";
import type { AttendanceStatus } from "@/features/training/domain/attendance";

export async function generateMetadata() {
  return { title: (await getTranslations("training"))("attendanceReport") };
}

const isDate = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);
const CELL: Record<AttendanceStatus, string> = {
  present: "bg-success",
  late: "bg-warning",
  absent: "bg-danger",
  excused: "bg-info",
};
const HEATMAP_MAX = 30;

export default async function AttendanceReportPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const [t, format, ctx, sp] = await Promise.all([getTranslations(), getFormatter(), getUserContext(), searchParams]);
  const ts = ctx.activeTeamSeason;
  if (!ts) return <EmptyState title={t("dashboard.noTeam")} />;

  const today = athensToday();
  const to = isDate(sp.to) ?? today;
  const from = isDate(sp.from) ?? shiftDate(to, -56);
  const { sessions, assignments } = await getAttendanceReport(
    ts.id,
    from,
    to,
    athensToIso(from, "00:00"),
    athensToIso(shiftDate(to, 1), "00:00"),
  );

  const athletes = new Map<
    string,
    { id: string; name: string; cap: number | null; position: string; starts: string; ends: string | null }
  >();
  for (const a of assignments) {
    if (!a.athlete || athletes.has(a.athlete.id)) continue;
    athletes.set(a.athlete.id, {
      id: a.athlete.id,
      name: `${a.athlete.first_name} ${a.athlete.last_name}`,
      cap: a.cap_number,
      position: a.athlete.position,
      starts: a.starts_on,
      ends: a.ends_on,
    });
  }
  const sessionDates = sessions.map((s) => ({ id: s.id, date: isoToAthens(s.starts_at).date, attendance: s.attendance ?? [] }));
  const rows = [...athletes.values()]
    .map((a) => {
      // Only sessions while the athlete was on the team
      const marks: Mark[] = sessionDates
        .filter((s) => s.date >= a.starts && (!a.ends || s.date <= a.ends))
        .map((s) => ({
          sessionId: s.id,
          date: s.date,
          status: (s.attendance.find((r) => r.athlete_id === a.id)?.status ?? null) as AttendanceStatus | null,
        }));
      return { ...a, marks, summary: summarise(marks) };
    })
    .sort((x, y) => (x.cap ?? 99) - (y.cap ?? 99) || x.name.localeCompare(y.name, "el"));

  const team = summarise(rows.flatMap((r) => r.marks));
  const alerts = rows.filter((r) => r.summary.absentRun >= ABSENT_ALERT);
  const recorded = sessionDates.filter((s) => s.attendance.length > 0).length;
  const heat = sessionDates.slice(-HEATMAP_MAX);
  const fmtShort = (d: string) => format.dateTime(new Date(`${d}T12:00:00Z`), { day: "numeric", month: "numeric" });
  const pct = (v: number | null) => (v == null ? "—" : format.number(v, { style: "percent" }));

  return (
    <>
      <PageHeader title={t("training.attendanceReport")} description={`${ts.teamName} · ${ts.seasonName}`} />
      <TrainingTabs />

      <form className="mb-6 flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1 text-xs">
          {t("common.from")}
          <Input type="date" name="from" defaultValue={from} className="w-40" />
        </label>
        <label className="flex flex-col gap-1 text-xs">
          {t("common.to")}
          <Input type="date" name="to" defaultValue={to} className="w-40" />
        </label>
        <Button type="submit" variant="secondary">
          {t("common.search")}
        </Button>
      </form>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label={t("training.teamRate")} value={pct(team.rate)} hint={t("training.rateHint")} />
        <StatCard
          label={t("training.sessionsHeld")}
          value={sessionDates.length}
          hint={t("training.recordedCount", { count: recorded })}
        />
        <StatCard label={t("attendanceStatus.late")} value={team.counts.late} />
        <StatCard label={t("training.followUps")} value={alerts.length} hint={t("training.followUpHint", { n: ABSENT_ALERT })} />
      </div>

      {alerts.length ? (
        <Alert tone="warning">
          <span className="font-medium">{t("training.followUpTitle", { n: ABSENT_ALERT })}</span>{" "}
          {alerts.map((a) => `${a.name} (${a.summary.absentRun})`).join(", ")}
        </Alert>
      ) : null}

      {rows.length === 0 || sessionDates.length === 0 ? (
        <EmptyState title={t("training.noAttendanceData")} />
      ) : (
        <Card className="mt-6">
          <CardTitle>{t("training.perAthlete")}</CardTitle>
          <Table>
            <thead>
              <tr>
                <Th>{t("ergo.athlete")}</Th>
                <Th className="text-right">{t("training.rate")}</Th>
                <Th className="text-right" title={t("attendanceStatus.present")}>
                  {t("training.presentShort")}
                </Th>
                <Th className="text-right" title={t("attendanceStatus.late")}>
                  {t("training.lateShort")}
                </Th>
                <Th className="text-right" title={t("attendanceStatus.absent")}>
                  {t("training.absentShort")}
                </Th>
                <Th className="text-right" title={t("attendanceStatus.excused")}>
                  {t("training.excusedShort")}
                </Th>
                <Th className="text-right">{t("training.streak")}</Th>
                <Th>{t("training.lastSessions", { count: heat.length })}</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const byId = new Map(r.marks.map((m) => [m.sessionId, m.status]));
                const alert = r.summary.absentRun >= ABSENT_ALERT;
                return (
                  <tr key={r.id}>
                    <Td>
                      <Link href={`/athletes/${r.id}`} className="flex items-center gap-2 hover:underline">
                        <CapToken number={r.cap} goalkeeper={r.position === "goalkeeper"} />
                        <span className="whitespace-nowrap">{r.name}</span>
                        {alert ? <AlertTriangle className="text-danger size-4" aria-label={t("training.followUps")} /> : null}
                      </Link>
                    </Td>
                    <Td
                      className={cn(
                        "tabular text-right font-semibold",
                        r.summary.rate != null && r.summary.rate < 0.75 && "text-danger",
                      )}
                    >
                      {pct(r.summary.rate)}
                    </Td>
                    <Td className="tabular text-right">{r.summary.counts.present}</Td>
                    <Td className="tabular text-right">{r.summary.counts.late}</Td>
                    <Td className="tabular text-right">{r.summary.counts.absent}</Td>
                    <Td className="tabular text-right">{r.summary.counts.excused}</Td>
                    <Td className="tabular text-right whitespace-nowrap">
                      {r.summary.streak >= 5 ? <Flame className="text-warning mr-1 inline size-3.5" aria-hidden /> : null}
                      {r.summary.streak}
                    </Td>
                    <Td>
                      <div className="flex gap-0.5">
                        {heat.map((s) => {
                          const st = byId.get(s.id);
                          const onTeam = byId.has(s.id);
                          return (
                            <Link
                              key={s.id}
                              href={`/training/${s.id}`}
                              title={`${fmtShort(s.date)} · ${st ? t(`attendanceStatus.${st}`) : onTeam ? t("training.notRecorded") : "—"}`}
                              className={cn(
                                "block size-3 rounded-sm",
                                st ? CELL[st] : onTeam ? "border-border border" : "bg-transparent",
                              )}
                            />
                          );
                        })}
                      </div>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
          <p className="text-muted-foreground mt-3 flex flex-wrap gap-3 text-xs">
            {(["present", "late", "absent", "excused"] as const).map((s) => (
              <span key={s} className="inline-flex items-center gap-1">
                <span className={cn("inline-block size-2.5 rounded-sm", CELL[s])} /> {t(`attendanceStatus.${s}`)}
              </span>
            ))}
            <span className="inline-flex items-center gap-1">
              <span className="border-border inline-block size-2.5 rounded-sm border" /> {t("training.notRecorded")}
            </span>
            <span>{t("training.streakHint")}</span>
          </p>
        </Card>
      )}
    </>
  );
}
