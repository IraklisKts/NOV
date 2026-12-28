import Link from "next/link";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { Card, CardTitle, EmptyState, PageHeader } from "@/components/ui/display";
import { getUserContext } from "@/lib/auth/context";
import { athensToIso, athensToday, shiftDate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { TrainingTabs } from "@/features/training/components/training-tabs";
import { SwimChart, type SwimBar } from "@/features/swim/components/swim-chart";
import { ZoneShare } from "@/features/swim/components/zone-share";
import { formatSet, monthWeeks, shiftMonth, summariseSwim, totalMetres, weekDays, type Range } from "@/features/swim/domain/swum";
import { getSwimSessions, getZoneNames } from "@/features/swim/server/queries";

export async function generateMetadata() {
  return { title: (await getTranslations("training"))("swim") };
}

const VIEWS = ["week", "month"] as const;
const isDate = (d: string | undefined): d is string =>
  !!d && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`));

export default async function SwimPage({ searchParams }: { searchParams: Promise<{ view?: string; d?: string }> }) {
  const [t, tt, format, locale, ctx, sp] = await Promise.all([
    getTranslations("swim"),
    getTranslations(),
    getFormatter(),
    getLocale(),
    getUserContext(),
    searchParams,
  ]);
  const ts = ctx.activeTeamSeason;
  if (!ts) return <EmptyState title={tt("dashboard.noTeam")} />;

  const today = athensToday();
  const view = sp.view === "month" ? "month" : "week";
  const date = isDate(sp.d) ? sp.d : today;
  const month = date.slice(0, 7);
  const ranges: Range[] = view === "week" ? weekDays(date) : monthWeeks(month);
  const period: Range = { from: ranges[0]!.from, to: ranges.at(-1)!.to };

  const [sessions, zoneNames] = await Promise.all([
    getSwimSessions(ts.id, athensToIso(period.from, "00:00"), athensToIso(shiftDate(period.to, 1), "00:00")),
    getZoneNames(ts.organizationId, locale),
  ]);
  const now = new Date().toISOString();
  const held = sessions.filter((s) => new Date(s.startsAt).toISOString() <= now);
  const ahead = sessions.filter((s) => !held.includes(s));
  const done = summariseSwim(held, period);
  const all = summariseSwim(sessions, period);
  const planned = all.metres - done.metres;

  const noon = (d: string) => new Date(`${d}T12:00:00Z`);
  const metres = (n: number) => t("metres", { value: format.number(Math.round(n)) });
  const fmtRange = (r: Range) =>
    r.from === r.to
      ? format.dateTime(noon(r.from), { day: "numeric", month: "long" })
      : format.dateTimeRange(noon(r.from), noon(r.to), { day: "numeric", month: "short" });
  const href = (v: string, d: string) => `/training/swim?view=${v}&d=${d}`;
  const step = (by: number) => (view === "week" ? shiftDate(period.from, 7 * by) : `${shiftMonth(month, by)}-01`);
  const isCurrent = today >= period.from && today <= period.to;
  const title = view === "week" ? fmtRange(period) : format.dateTime(noon(`${month}-01`), { month: "long", year: "numeric" });

  const bars: SwimBar[] = ranges.map((r) => {
    const s = summariseSwim(sessions, r);
    const swum = summariseSwim(held, r);
    return {
      key: r.from,
      label:
        view === "week"
          ? format.dateTime(noon(r.from), { weekday: "short" })
          : r.from === r.to
            ? String(Number(r.from.slice(8)))
            : `${Number(r.from.slice(8))}–${Number(r.to.slice(8))}`,
      sublabel: view === "week" ? String(Number(r.from.slice(8))) : undefined,
      title: view === "week" ? format.dateTime(noon(r.from), { weekday: "long", day: "numeric", month: "long" }) : fmtRange(r),
      metres: s.metres,
      swum: swum.byZone,
      planned: summariseSwim(ahead, r).byZone,
      sessions: s.sessions,
      load: s.load,
      current: today >= r.from && today <= r.to,
      plannedMetres: s.metres - swum.metres,
    };
  });

  return (
    <>
      <PageHeader title={tt("training.swim")} description={`${ts.teamName} · ${ts.seasonName}`} />
      <TrainingTabs />

      <div className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-3">
        <nav aria-label={t("period")} className="border-border flex rounded-md border p-1 text-sm">
          {VIEWS.map((v) => (
            <Link
              key={v}
              href={href(v, isCurrent ? today : period.from)}
              aria-current={v === view ? "page" : undefined}
              className={cn(
                "rounded px-3 py-1.5",
                v === view ? "bg-primary text-primary-foreground font-medium" : "hover:bg-surface",
              )}
            >
              {t(`view.${v}`)}
            </Link>
          ))}
        </nav>
        <div className="flex min-w-0 items-center gap-2">
          <PeriodLink href={href(view, step(-1))} label={tt("common.previous")}>
            <ChevronLeft className="size-4" aria-hidden />
          </PeriodLink>
          <h2 className="min-w-0 text-center text-base font-semibold sm:min-w-52">{title}</h2>
          <PeriodLink href={href(view, step(1))} label={tt("common.next")}>
            <ChevronRight className="size-4" aria-hidden />
          </PeriodLink>
          {!isCurrent ? (
            <Link href={href(view, today)} className="text-primary text-sm whitespace-nowrap hover:underline">
              {t(`current.${view}`)}
            </Link>
          ) : null}
        </div>
      </div>

      {sessions.length === 0 ? (
        <EmptyState title={tt("training.noLoad")} />
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardTitle>{t(`chart.${view}`)}</CardTitle>
            <div className="mb-4">
              <p className="text-2xl font-semibold">
                {metres(done.metres)}
                {planned > 0 ? (
                  <span className="text-muted-foreground text-sm font-normal">
                    {" "}
                    {t("plusPlanned", { metres: metres(planned) })}
                  </span>
                ) : null}
              </p>
              <p className="text-muted-foreground mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-xs">
                {done.recorded ? <span>{t("perSession", { metres: metres(done.metres / done.recorded) })}</span> : null}
                <span>{t("recorded", { recorded: done.recorded, count: done.sessions })}</span>
                {done.load ? <span>{t("loadExplained", { load: format.number(done.load) })}</span> : null}
              </p>
            </div>
            {all.metres > 0 ? (
              <SwimChart bars={bars} zoneNames={zoneNames} label={`${t(`chart.${view}`)}, ${title}`} />
            ) : (
              <p className="text-muted-foreground text-sm">{t("noMetres")}</p>
            )}
            {planned > 0 ? <p className="text-muted-foreground mt-3 text-xs">{t("plannedFaded")}</p> : null}
          </Card>

          <Card>
            <CardTitle>{t("zonesTitle")}</CardTitle>
            <ZoneShare byZone={done.metres > 0 ? done.byZone : all.byZone} zoneNames={zoneNames} />
          </Card>

          <Card className="lg:col-span-3">
            <CardTitle>{t(`list.${view}`)}</CardTitle>
            <ul className="divide-border -my-2.5 flex flex-col divide-y text-sm">
              {view === "week"
                ? sessions.map((s) => (
                    <li key={s.id} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <Link href={`/training/${s.id}`} className="font-medium hover:underline">
                          {format.dateTime(new Date(s.startsAt), "weekday")} · {format.dateTime(new Date(s.startsAt), "time")}
                          {s.title ? ` · ${s.title}` : ""}
                        </Link>
                        {s.sets.length ? (
                          <p className="text-muted-foreground tabular">
                            {s.sets.map((x) => `${formatSet(x)}${x.zone ? ` ${x.zone}` : ""}`).join(", ")}
                          </p>
                        ) : null}
                      </div>
                      {s.sets.length ? (
                        <span className="text-right whitespace-nowrap">
                          <span className="tabular font-semibold">{metres(totalMetres(s.sets))}</span>
                          <span className="text-muted-foreground block text-xs">
                            {new Date(s.startsAt).toISOString() > now
                              ? t("plannedTag")
                              : t("loadValue", { load: format.number(s.minutes * (s.intensity ?? 0)) })}
                          </span>
                        </span>
                      ) : ts.canCoach ? (
                        <Link
                          href={`/training/${s.id}?step=swim`}
                          className="text-primary inline-flex items-center gap-1 whitespace-nowrap hover:underline"
                        >
                          <Plus className="size-4" aria-hidden /> {t("addMetres")}
                        </Link>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </li>
                  ))
                : bars.map((b) => (
                    <li key={b.key} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <Link href={href("week", b.key)} className="font-medium hover:underline">
                          {b.title}
                        </Link>
                        <p className="text-muted-foreground">{tt("training.sessionsCount", { count: b.sessions })}</p>
                      </div>
                      <span className="text-right whitespace-nowrap">
                        <span className="tabular font-semibold">{metres(b.metres)}</span>
                        <span className="text-muted-foreground block text-xs">
                          {t("loadValue", { load: format.number(b.load) })}
                        </span>
                      </span>
                    </li>
                  ))}
            </ul>
          </Card>
        </div>
      )}
      <p className="text-muted-foreground mt-4 text-xs">{t("explain")}</p>
    </>
  );
}

function PeriodLink({ href, label, children }: { href: string; label: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-label={label}
      className="border-border hover:bg-surface inline-flex size-10 shrink-0 items-center justify-center rounded-md border"
    >
      {children}
    </Link>
  );
}
