import { TrainingTabs } from "@/features/training/components/training-tabs";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { ChevronLeft, ChevronRight, Download, Plus } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Badge, EmptyState, PageHeader } from "@/components/ui/display";
import { getUserContext } from "@/lib/auth/context";
import { athensToday, athensWeek, isoToAthens, shiftDate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { getSessionsBetween } from "@/features/training/server/queries";
import { CopyWeekButton } from "@/features/training/components/training-extras";
import { FOCUS_COLORS, weeklyLoad, type FocusArea } from "@/features/training/domain/load";

export async function generateMetadata() {
  return { title: (await getTranslations("training"))("title") };
}

const statusTone = { scheduled: "primary", completed: "success", cancelled: "neutral" } as const;

export default async function TrainingPage({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  const [t, format, ctx, sp] = await Promise.all([getTranslations(), getFormatter(), getUserContext(), searchParams]);
  const ts = ctx.activeTeamSeason;
  if (!ts) return <EmptyState title={t("dashboard.noTeam")} />;

  const today = athensToday();
  const anchor = sp.week && /^\d{4}-\d{2}-\d{2}$/.test(sp.week) ? sp.week : today;
  const week = athensWeek(anchor);
  const sessions = await getSessionsBetween(ts.id, week.start, week.end);
  const byDay = new Map<string, typeof sessions>();
  for (const s of sessions) {
    const d = isoToAthens(s.starts_at).date;
    byDay.set(d, [...(byDay.get(d) ?? []), s]);
  }
  const fmtDay = (d: string) => format.dateTime(new Date(`${d}T12:00:00Z`), "weekday");
  const fmtShort = (d: string) => format.dateTime(new Date(`${d}T12:00:00Z`), { day: "numeric", month: "short" });
  const [summary] = weeklyLoad(
    sessions
      .filter((s) => s.status !== "cancelled")
      .map((s) => ({
        week: week.days[0],
        minutes: Math.round((new Date(s.ends_at).getTime() - new Date(s.starts_at).getTime()) / 60000),
        intensity: s.intensity,
        focus: s.focus ?? [],
      })),
    [week.days[0]],
  );
  const copyTargets = [1, 2, 3, 4].map((n) => {
    const monday = shiftDate(week.days[0], 7 * n);
    return { value: monday, label: t("training.weekStarting", { date: fmtShort(monday) }) };
  });

  return (
    <>
      <PageHeader
        title={t("training.title")}
        description={`${ts.teamName} · ${ts.seasonName}`}
        actions={
          <>
            <ButtonLink href={`/training/export?week=${week.days[0]}`} variant="secondary" prefetch={false}>
              <Download aria-hidden /> {t("training.exportAttendance")}
            </ButtonLink>
            {ts.canCoach ? (
              <ButtonLink href={`/training/new?date=${week.days.includes(today) ? today : week.days[0]}`}>
                <Plus aria-hidden /> {t("training.new")}
              </ButtonLink>
            ) : null}
          </>
        }
      />
      <TrainingTabs />

      <div className="mb-4 flex items-center justify-between gap-2">
        <ButtonLink
          href={`/training?week=${shiftDate(week.days[0], -7)}`}
          variant="outline"
          size="icon"
          aria-label={t("common.previous")}
        >
          <ChevronLeft />
        </ButtonLink>
        <div className="text-center">
          <p className="text-sm font-medium">{t("training.weekOf", { from: fmtDay(week.days[0]), to: fmtDay(week.days[6]) })}</p>
          {!week.days.includes(today) ? (
            <Link href="/training" className="text-primary text-xs hover:underline">
              {t("common.today")}
            </Link>
          ) : null}
        </div>
        <ButtonLink
          href={`/training?week=${shiftDate(week.days[0], 7)}`}
          variant="outline"
          size="icon"
          aria-label={t("common.next")}
        >
          <ChevronRight />
        </ButtonLink>
      </div>

      {sessions.length > 0 ? (
        <div className="bg-surface mb-4 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-md px-4 py-3 text-sm">
          <span>
            {t("training.sessionsCount", { count: summary.sessions })} ·{" "}
            <span className="tabular">{t("training.minutesTotal", { minutes: summary.minutes })}</span>
          </span>
          <span>
            {t("training.avgIntensity")}:{" "}
            <strong className="tabular">{summary.avgIntensity == null ? "—" : summary.avgIntensity.toFixed(1)}</strong>
          </span>
          <span>
            {t("training.loadUnits")}: <strong className="tabular">{summary.load}</strong>
          </span>
          <span className="flex flex-wrap gap-2">
            {Object.entries(summary.byFocus)
              .filter(([k]) => k !== "unspecified")
              .map(([k, v]) => (
                <span key={k} className="inline-flex items-center gap-1 text-xs">
                  <span className="inline-block size-2 rounded-full" style={{ background: FOCUS_COLORS[k as FocusArea] }} />
                  {t(`training.focus.${k}` as "training.focus.swimming")} {Math.round(v ?? 0)}′
                </span>
              ))}
          </span>
          {ts.canCoach ? (
            <span className="ml-auto">
              <CopyWeekButton monday={week.days[0]} targets={copyTargets} />
            </span>
          ) : null}
        </div>
      ) : null}

      {sessions.length === 0 && ts.canCoach ? (
        <p className="text-muted-foreground mb-3 text-sm">{t("training.noSessions")}</p>
      ) : null}
      {sessions.length === 0 && !ts.canCoach ? (
        <EmptyState title={t("training.noSessions")} />
      ) : (
        <ol className="grid gap-3 md:grid-cols-7">
          {week.days.map((d) => (
            <li key={d} className={cn("flex flex-col gap-2 rounded-md p-2 md:min-h-40", d === today && "bg-accent/10")}>
              <div className="flex min-h-8 items-center justify-between gap-1">
                <p className={cn("text-muted-foreground text-xs font-medium", d === today && "text-primary")}>{fmtDay(d)}</p>
                {ts.canCoach ? (
                  <Link
                    href={`/training/new?date=${d}`}
                    aria-label={t("training.newOn", { date: fmtDay(d) })}
                    title={t("training.new")}
                    className="text-muted-foreground hover:bg-surface hover:text-primary flex size-8 shrink-0 items-center justify-center rounded-md max-lg:size-11"
                  >
                    <Plus className="size-4" aria-hidden />
                  </Link>
                ) : null}
              </div>
              {(byDay.get(d) ?? []).map((s) => {
                const recorded = s.attendance?.length ?? 0;
                const present = s.attendance?.filter((a) => a.status === "present" || a.status === "late").length ?? 0;
                return (
                  <Link
                    key={s.id}
                    href={`/training/${s.id}`}
                    className={cn(
                      "border-border bg-background hover:border-primary flex flex-col gap-1 rounded-md border p-2 text-sm",
                      s.status === "cancelled" && "line-through opacity-60",
                    )}
                  >
                    <span className="tabular font-medium">
                      {format.dateTime(new Date(s.starts_at), "time")}–{format.dateTime(new Date(s.ends_at), "time")}
                    </span>
                    <span className="text-muted-foreground truncate text-xs">{s.title ?? s.venue?.name ?? ""}</span>
                    {(s.focus ?? []).length > 0 || s.intensity ? (
                      <span className="flex items-center gap-1" aria-hidden>
                        {(s.focus ?? []).map((f) => (
                          <span
                            key={f}
                            title={t(`training.focus.${f}` as "training.focus.swimming")}
                            className="inline-block size-2 rounded-full"
                            style={{ background: FOCUS_COLORS[f as FocusArea] }}
                          />
                        ))}
                        {s.intensity ? (
                          <span className="text-muted-foreground tabular ml-auto text-[10px]" title={t("training.intensity")}>
                            {s.intensity}/10
                          </span>
                        ) : null}
                      </span>
                    ) : null}
                    <span className="flex flex-wrap gap-1">
                      <Badge tone={statusTone[s.status]}>{t(`sessionStatus.${s.status}`)}</Badge>
                      {recorded > 0 ? (
                        <Badge tone="success">
                          {present}/{recorded}
                        </Badge>
                      ) : null}
                    </span>
                  </Link>
                );
              })}
            </li>
          ))}
        </ol>
      )}
    </>
  );
}
