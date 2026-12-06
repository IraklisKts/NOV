import { TrainingTabs } from "@/features/training/components/training-tabs";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { AlertTriangle } from "lucide-react";
import { Card, CardTitle, EmptyState, PageHeader, StatCard, Table, Td, Th } from "@/components/ui/display";
import { getUserContext } from "@/lib/auth/context";
import { athensToday, athensWeek, isoToAthens, shiftDate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { getAthleteLoads, getLoadSessions } from "@/features/training/server/queries";
import { AthleteLoadCard } from "@/features/training/components/athlete-load";
import { FOCUS_AREAS, FOCUS_COLORS, LOAD_SPIKE, weeklyLoad } from "@/features/training/domain/load";
import { mean } from "@/features/ergometrics/domain/values";

export async function generateMetadata() {
  return { title: (await getTranslations("training"))("load") };
}

const RANGES = [8, 12, 26] as const;

export default async function TrainingLoadPage({ searchParams }: { searchParams: Promise<{ weeks?: string }> }) {
  const [t, format, ctx, sp] = await Promise.all([getTranslations(), getFormatter(), getUserContext(), searchParams]);
  const ts = ctx.activeTeamSeason;
  if (!ts) return <EmptyState title={t("dashboard.noTeam")} />;

  const span = RANGES.find((r) => String(r) === sp.weeks) ?? 12;
  const thisMonday = athensWeek(athensToday()).days[0];
  // `span` weeks back plus two weeks ahead (what is already planned)
  const mondays = Array.from({ length: span + 2 }, (_, i) => shiftDate(thisMonday, 7 * (i - span + 1)));
  const fromIso = athensWeek(mondays[0]).start;
  const toIso = athensWeek(mondays[mondays.length - 1]).end;
  const [sessions, athleteLoads] = await Promise.all([getLoadSessions(ts.id, fromIso, toIso), getAthleteLoads(ts.id)]);
  const weekOf = (iso: string) => athensWeek(isoToAthens(iso).date).days[0];
  const weeks = weeklyLoad(
    sessions.map((s) => ({
      week: weekOf(s.starts_at),
      minutes: Math.round((new Date(s.ends_at).getTime() - new Date(s.starts_at).getTime()) / 60000),
      intensity: s.intensity,
      focus: s.focus ?? [],
    })),
    mondays,
  );
  const ratingOf = (w: string) =>
    mean(sessions.filter((s) => s.rating != null && weekOf(s.starts_at) === w).map((s) => s.rating!));

  const current = weeks.find((w) => w.week === thisMonday)!;
  const last4 = weeks.filter((w) => w.week < thisMonday).slice(-4);
  const avg4 = mean(last4.map((w) => w.load));
  const ratings4 = sessions.filter((s) => s.rating != null && last4.some((w) => w.week === weekOf(s.starts_at)));
  const maxMinutes = Math.max(60, ...weeks.map((w) => w.minutes));
  const maxLoad = Math.max(1, ...weeks.map((w) => w.load));
  const fmtShort = (d: string) => format.dateTime(new Date(`${d}T12:00:00Z`), { day: "numeric", month: "short" });
  const ratio = avg4 ? current.load / avg4 : null;
  const unrated = sessions.filter((s) => s.intensity == null).length;

  return (
    <>
      <PageHeader title={t("training.load")} description={`${ts.teamName} · ${ts.seasonName}`} />
      <TrainingTabs />

      <nav className="mb-4 flex gap-2 text-sm" aria-label={t("training.range")}>
        {RANGES.map((r) => (
          <Link
            key={r}
            href={`/training/load?weeks=${r}`}
            aria-current={r === span ? "page" : undefined}
            className={cn(
              "rounded-full border px-3 py-1",
              r === span ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-surface",
            )}
          >
            {t("training.lastWeeks", { count: r })}
          </Link>
        ))}
      </nav>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label={t("training.thisWeekLoad")}
          value={current.load}
          hint={t("training.minutesTotal", { minutes: current.minutes })}
        />
        <StatCard
          label={t("training.avg4Load")}
          value={avg4 == null ? "—" : Math.round(avg4)}
          hint={
            ratio == null ? undefined : t("training.ratioHint", { ratio: format.number(ratio, { maximumFractionDigits: 2 }) })
          }
        />
        <StatCard
          label={t("training.avgIntensity")}
          value={current.avgIntensity == null ? "—" : current.avgIntensity.toFixed(1)}
          hint={t("training.thisWeek")}
        />
        <StatCard
          label={t("training.avgRating")}
          value={ratings4.length ? (mean(ratings4.map((s) => s.rating!)) ?? 0).toFixed(1) : "—"}
          hint={t("training.last4Weeks")}
        />
      </div>

      <div className="mb-6">
        <AthleteLoadCard rows={athleteLoads} />
      </div>

      {sessions.length === 0 ? (
        <EmptyState title={t("training.noLoad")} />
      ) : (
        <div className="flex flex-col gap-6">
          <Card>
            <CardTitle>{t("training.minutesByFocus")}</CardTitle>
            <div className="flex h-56 items-end gap-1.5 overflow-x-auto" role="img" aria-label={t("training.minutesByFocus")}>
              {weeks.map((w) => (
                <div key={w.week} className="flex h-full min-w-8 flex-1 flex-col items-center justify-end gap-1">
                  <span className="text-muted-foreground tabular text-[10px]">{w.minutes || ""}</span>
                  <div
                    className={cn(
                      "flex w-full flex-col-reverse overflow-hidden rounded-t",
                      w.week > thisMonday && "opacity-50",
                      w.week === thisMonday && "ring-primary ring-2",
                    )}
                    style={{ height: `${(w.minutes / maxMinutes) * 85}%` }}
                    title={`${fmtShort(w.week)} · ${w.minutes}′`}
                  >
                    {[...FOCUS_AREAS, "unspecified" as const].map((f) =>
                      w.byFocus[f] ? (
                        <div
                          key={f}
                          style={{
                            height: `${(w.byFocus[f]! / w.minutes) * 100}%`,
                            background: f === "unspecified" ? "var(--border)" : FOCUS_COLORS[f],
                          }}
                        />
                      ) : null,
                    )}
                  </div>
                  <span className="text-muted-foreground text-[10px] whitespace-nowrap">{fmtShort(w.week)}</span>
                </div>
              ))}
            </div>
            <p className="text-muted-foreground mt-3 flex flex-wrap gap-3 text-xs">
              {FOCUS_AREAS.map((f) => (
                <span key={f} className="inline-flex items-center gap-1">
                  <span className="inline-block size-2 rounded-full" style={{ background: FOCUS_COLORS[f] }} />
                  {t(`training.focus.${f}`)}
                </span>
              ))}
              <span className="inline-flex items-center gap-1">
                <span className="bg-border inline-block size-2 rounded-full" />
                {t("training.focusUnspecified")}
              </span>
              <span>{t("training.plannedFaded")}</span>
            </p>
          </Card>

          <Card>
            <CardTitle>{t("training.weeklyLoad")}</CardTitle>
            <Table>
              <thead>
                <tr>
                  <Th>{t("training.week")}</Th>
                  <Th className="text-right">{t("training.sessionsShort")}</Th>
                  <Th className="text-right">{t("planner.minutes")}</Th>
                  <Th className="text-right">{t("training.avgIntensity")}</Th>
                  <Th>{t("training.loadUnits")}</Th>
                  <Th className="text-right">{t("training.change")}</Th>
                  <Th className="text-right">{t("training.avgRating")}</Th>
                </tr>
              </thead>
              <tbody>
                {[...weeks].reverse().map((w) => {
                  const spike = w.change != null && w.change > LOAD_SPIKE;
                  const r = ratingOf(w.week);
                  return (
                    <tr key={w.week} className={cn(w.week === thisMonday && "bg-surface")}>
                      <Td className="whitespace-nowrap">
                        <Link href={`/training?week=${w.week}`} className="hover:underline">
                          {fmtShort(w.week)}
                        </Link>
                        {w.week > thisMonday ? (
                          <span className="text-muted-foreground ml-1 text-xs">({t("training.planned")})</span>
                        ) : null}
                      </Td>
                      <Td className="tabular text-right">{w.sessions}</Td>
                      <Td className="tabular text-right">{w.minutes}</Td>
                      <Td className="tabular text-right">{w.avgIntensity == null ? "—" : w.avgIntensity.toFixed(1)}</Td>
                      <Td>
                        <div className="flex items-center gap-2">
                          <div className="bg-primary h-2.5 rounded" style={{ width: `${(w.load / maxLoad) * 8}rem` }} />
                          <span className="tabular text-xs">{w.load}</span>
                        </div>
                      </Td>
                      <Td className={cn("tabular text-right whitespace-nowrap", spike && "text-danger font-semibold")}>
                        {w.change == null ? "—" : `${w.change > 0 ? "+" : ""}${format.number(w.change, { style: "percent" })}`}
                        {spike ? <AlertTriangle className="ml-1 inline size-3.5" aria-label={t("training.spike")} /> : null}
                      </Td>
                      <Td className="tabular text-right">{r == null ? "—" : r.toFixed(1)}</Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
            <p className="text-muted-foreground mt-3 text-xs">
              {t("training.loadFormula", { spike: Math.round(LOAD_SPIKE * 100) })}
              {unrated ? ` ${t("training.unratedSessions", { count: unrated })}` : ""}
            </p>
          </Card>
        </div>
      )}
    </>
  );
}
