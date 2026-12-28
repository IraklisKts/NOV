import Link from "next/link";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { Badge, Card, CardTitle, EmptyState, PageHeader } from "@/components/ui/display";
import { ButtonLink } from "@/components/ui/button";
import { getUserContext } from "@/lib/auth/context";
import { athensToIso, athensToday, isoToAthens } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { TrainingTabs } from "@/features/training/components/training-tabs";
import { addDays, daysBetween, mondayOf, overlaps } from "@/features/periodization/domain/dates";
import { planWeekSessions, type PlannedSession } from "@/features/periodization/domain/week-template";
import { suggestSet, type ZoneCode } from "@/features/periodization/domain/swim-sets";
import {
  getLatestCss,
  getMatchesBetween,
  getPeriodization,
  getSessionsBetween,
  tracksOf,
} from "@/features/periodization/server/queries";
import { formatPace } from "@/features/periodization/domain/zones";
import { PhaseBadge, ZONE_COLORS } from "@/features/periodization/components/display";
import { SwimSetView } from "@/features/periodization/components/swim-set";
import type { Phase } from "@/features/periodization/domain/plan";

export async function generateMetadata() {
  return { title: (await getTranslations("periodization.calendar"))("title") };
}

const PHASE_BG: Record<Phase, string> = {
  general_prep: "bg-info",
  specific_prep: "bg-primary",
  pre_competition: "bg-warning",
  taper: "bg-success",
  competition: "bg-danger",
  recovery: "bg-muted-foreground",
};
const SWIM_BLOCKS = new Set(["swim_long", "swim_short", "activation"]);

const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

export default async function TrainingCalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; day?: string }>;
}) {
  const [t, format, locale, ctx, sp] = await Promise.all([
    getTranslations(),
    getFormatter(),
    getLocale(),
    getUserContext(),
    searchParams,
  ]);
  const ts = ctx.activeTeamSeason;
  if (!ts) return <EmptyState title={t("dashboard.noTeam")} />;

  const today = athensToday();
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? "") ? sp.month! : today.slice(0, 7);
  const first = `${month}-01`;
  const nextMonth = addDays(first, 32).slice(0, 7);
  const prevMonth = addDays(first, -1).slice(0, 7);
  const last = addDays(`${nextMonth}-01`, -1);
  const gridStart = mondayOf(first);
  const gridEnd = addDays(mondayOf(last), 6);
  const day =
    sp.day && /^\d{4}-\d{2}-\d{2}$/.test(sp.day) && sp.day >= gridStart && sp.day <= gridEnd
      ? sp.day
      : today.startsWith(month)
        ? today
        : first;

  const [p, css, sessions, matches] = await Promise.all([
    getPeriodization(ts.id),
    getLatestCss(ts.id),
    getSessionsBetween(ts.id, athensToIso(gridStart, "00:00"), athensToIso(addDays(gridEnd, 1), "00:00")),
    getMatchesBetween(ts.id, athensToIso(gridStart, "00:00"), athensToIso(addDays(gridEnd, 1), "00:00")),
  ]);
  const matchesOn = (d: string) => matches.filter((m) => m.date === d);
  if (!p) return <EmptyState title={t("errors.notFoundTitle")} />;
  const tracks = tracksOf(p, locale);
  const profile = tracks[0]?.profile ?? "u16";

  // Planned week template for every Monday of the grid
  const competitionsOf = (trackId: string | null, monday: string) =>
    p.targets
      .filter(
        (x) =>
          x.priority !== "C" &&
          (x.ageGroupId ?? p.ownAgeGroupId) === trackId &&
          overlaps(x.startsOn, x.endsOn, monday, addDays(monday, 6)),
      )
      .map((x) => ({ startsOn: x.startsOn, endsOn: x.endsOn }));
  const weeks = new Map<string, { phase: Phase; load: number; planned: PlannedSession[]; otherPhase: Phase | null }>();
  for (let m = gridStart; m <= gridEnd; m = addDays(m, 7)) {
    const own = p.weeks.find((w) => w.ageGroupId === p.ownAgeGroupId && w.weekStart === m);
    if (!own) continue;
    const other = p.weeks.find((w) => w.ageGroupId !== p.ownAgeGroupId && w.weekStart === m);
    weeks.set(m, {
      phase: own.phase,
      load: own.load,
      otherPhase: other?.phase ?? null,
      planned: planWeekSessions({
        weekStart: m,
        primary: {
          phase: own.phase,
          load: own.load,
          content: own.content,
          competitions: competitionsOf(p.ownAgeGroupId, m),
          matches: matches.map((x) => x.date).filter((d) => d >= m && d <= addDays(m, 6)),
        },
        secondary: other ? { phase: other.phase, competitions: competitionsOf(other.ageGroupId, m) } : null,
        amDays: [1, 3, 5],
      }),
    });
  }

  // Swim groups' median CSS pace (s / 100 m) for target times
  const paceOf = (ids: string[]) => median(ids.filter((id) => css[id]).map((id) => 100 / css[id].css));
  const swimGroups = p.groups.filter((g) => g.kind === "swim");
  const groupPaces = (
    swimGroups.length
      ? swimGroups.map((g) => ({ name: g.name.split(" · ")[0], pace: paceOf(g.members) }))
      : [{ name: t("periodization.calendar.team"), pace: paceOf(Object.keys(css)) }]
  ).filter((g): g is { name: string; pace: number } => g.pace != null);

  const days: string[] = [];
  for (let d = gridStart; d <= gridEnd; d = addDays(d, 1)) days.push(d);
  const sessionsOn = (d: string) => sessions.filter((s) => s.status !== "cancelled" && isoToAthens(s.starts_at).date === d);
  const targetsOn = (d: string) => p.targets.filter((x) => overlaps(x.startsOn, x.endsOn, d, d));
  // The team's own targets in red; other age groups' (e.g. older athletes' championships) in blue
  const isOwnTarget = (x: { ageGroupId: string | null }) => (x.ageGroupId ?? p.ownAgeGroupId) === p.ownAgeGroupId;
  const trackName = (x: { ageGroupId: string | null }) =>
    tracks.find((tr) => tr.id === (x.ageGroupId ?? p.ownAgeGroupId))?.name ?? "";
  const plannedOn = (d: string) => weeks.get(mondayOf(d))?.planned.filter((s) => s.date === d) ?? [];
  const href = (m: string, d?: string) => `/training/calendar?month=${m}${d ? `&day=${d}` : ""}`;
  const fmtLong = (d: string) => format.dateTime(new Date(`${d}T12:00:00Z`), { weekday: "long", day: "numeric", month: "long" });
  const fmtTime = (iso: string) => isoToAthens(iso).time;

  const selWeek = weeks.get(mondayOf(day));
  const selPlanned = plannedOn(day);
  const seedBase = daysBetween("2026-01-01", day);

  return (
    <>
      <PageHeader title={t("periodization.calendar.title")} description={`${ts.teamName} · ${ts.seasonName}`} />
      <TrainingTabs />

      <div className="mb-4 flex items-center justify-between gap-2">
        <ButtonLink href={href(prevMonth)} variant="outline" size="icon" aria-label={t("common.previous")}>
          <ChevronLeft />
        </ButtonLink>
        <div className="text-center">
          <p className="font-medium capitalize">
            {format.dateTime(new Date(`${first}T12:00:00Z`), { month: "long", year: "numeric" })}
          </p>
          {!today.startsWith(month) ? (
            <Link href={href(today.slice(0, 7), today)} className="text-primary text-xs hover:underline">
              {t("common.today")}
            </Link>
          ) : null}
        </div>
        <ButtonLink href={href(nextMonth)} variant="outline" size="icon" aria-label={t("common.next")}>
          <ChevronRight />
        </ButtonLink>
      </div>

      <p className="text-muted-foreground mb-3 text-xs">{t("periodization.calendar.hint")}</p>

      <div className="border-border mb-6 overflow-x-auto rounded-[var(--radius-card)] border">
        <div className="grid grid-cols-7 sm:min-w-[44rem]">
          {[1, 2, 3, 4, 5, 6, 7].map((w) => (
            <div
              key={w}
              className="text-muted-foreground border-border border-b px-1 py-1.5 text-center text-xs font-medium sm:px-2 sm:text-left"
            >
              {t(`weekdays.${w}`)}
            </div>
          ))}
          {days.map((d) => {
            const week = weeks.get(mondayOf(d));
            const real = sessionsOn(d);
            const planned = plannedOn(d);
            const swimZones = [
              ...new Set(planned.flatMap((s) => s.blocks.filter((b) => SWIM_BLOCKS.has(b.kind) && b.zone).map((b) => b.zone!))),
            ].sort();
            const inMonth = d.startsWith(month);
            return (
              <Link
                key={d}
                href={href(month, d)}
                aria-current={d === day ? "date" : undefined}
                className={cn(
                  "border-border hover:bg-surface flex min-h-16 min-w-0 flex-col gap-1 border-r border-b p-1 text-xs sm:min-h-24 sm:p-1.5",
                  !inMonth && "opacity-45",
                  d === day && "bg-surface ring-primary ring-2 ring-inset",
                )}
              >
                <span className="flex items-center justify-between gap-1">
                  <span
                    className={cn("tabular font-medium", d === today && "bg-primary text-primary-foreground rounded-full px-1.5")}
                  >
                    {Number(d.slice(8))}
                  </span>
                  {week ? (
                    <span
                      className={cn("inline-block h-1.5 w-3 rounded-full sm:w-6", PHASE_BG[week.phase])}
                      title={t(`periodization.phase.${week.phase}`)}
                    />
                  ) : null}
                </span>
                {targetsOn(d).map((x) => (
                  <span
                    key={x.id}
                    className={cn("truncate rounded px-1", isOwnTarget(x) ? "bg-danger/12 text-danger" : "bg-info/12 text-info")}
                    title={`${trackName(x)}: ${x.title}`}
                  >
                    <span className="sm:hidden" aria-hidden>
                      ●
                    </span>
                    <span className="sr-only sm:not-sr-only">{x.title}</span>
                  </span>
                ))}
                {matchesOn(d).map((m) => (
                  <span key={m.id} className="bg-warning/15 text-warning truncate rounded px-1 font-medium" title={m.opponent}>
                    <span className="sm:hidden">{m.time}</span>
                    <span className="hidden sm:inline">
                      {m.time} {m.opponent}
                    </span>
                  </span>
                ))}
                {real.length ? (
                  <span className="text-foreground flex flex-wrap gap-x-1 text-[10px] sm:text-xs">
                    {real.map((s) => (
                      <span key={s.id}>{fmtTime(s.starts_at)}</span>
                    ))}
                  </span>
                ) : planned.length ? (
                  <span className="text-muted-foreground flex flex-wrap gap-x-1 text-[10px] sm:text-xs">
                    {planned.map((s, i) => (
                      <span key={i}>{t("periodization.calendar.minutesShort", { minutes: s.minutes })}</span>
                    ))}
                  </span>
                ) : null}
                {swimZones.length ? (
                  <span className="mt-auto flex flex-wrap gap-0.5" aria-label={swimZones.join(", ")}>
                    {swimZones.map((z) => (
                      <span
                        key={z}
                        className="inline-block size-1.5 rounded-full sm:size-2"
                        style={{ background: ZONE_COLORS[Number(z[1]) - 1] }}
                        title={z}
                      />
                    ))}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </div>
      </div>
      {tracks.length > 1 ? (
        <p className="text-muted-foreground -mt-4 mb-6 flex flex-wrap gap-x-4 gap-y-1 text-xs">
          {tracks.map((tr, i) => (
            <span key={tr.id} className="flex items-center gap-1.5">
              <span className={cn("inline-block size-2.5 rounded-sm", i === 0 ? "bg-danger" : "bg-info")} aria-hidden />
              {t("periodization.calendar.targetsOf", { track: tr.name })}
            </span>
          ))}
        </p>
      ) : null}

      <Card>
        <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <CardTitle className="capitalize">{fmtLong(day)}</CardTitle>
            {selWeek ? (
              <p className="flex flex-wrap items-center gap-2 text-sm">
                {tracks[0]?.name}: <PhaseBadge phase={selWeek.phase} />
                {selWeek.otherPhase && tracks[1] ? (
                  <>
                    · {tracks[1].name}: <PhaseBadge phase={selWeek.otherPhase} />
                  </>
                ) : null}
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            {ts.canCoach ? (
              <ButtonLink href={`/training/new?date=${day}`} variant="outline" size="sm">
                <Plus aria-hidden /> {t("training.new")}
              </ButtonLink>
            ) : null}
            {ts.canManage ? (
              <ButtonLink href={`/matches/new?date=${day}`} variant="outline" size="sm">
                <Plus aria-hidden /> {t("matches.new")}
              </ButtonLink>
            ) : null}
            <ButtonLink href={`/training/periodization/${mondayOf(day)}`} variant="outline" size="sm">
              {t("periodization.calendar.openWeek")}
            </ButtonLink>
          </div>
        </div>

        {matchesOn(day).map((m) => (
          <p key={m.id} className="mb-2 text-sm">
            <Badge tone="warning">{t("periodization.calendar.match")}</Badge>{" "}
            <Link href={`/matches/${m.id}`} className="font-medium hover:underline">
              {m.time} · {m.opponent}
            </Link>
          </p>
        ))}
        {targetsOn(day).map((x) => (
          <p key={x.id} className="mb-2 text-sm">
            <Badge tone={isOwnTarget(x) ? "danger" : "info"}>{x.priority}</Badge> <strong>{x.title}</strong>{" "}
            <span className="text-muted-foreground text-xs">· {trackName(x)}</span>
          </p>
        ))}

        {!selWeek ? (
          <p className="text-muted-foreground text-sm">{t("periodization.calendar.noPlan")}</p>
        ) : (
          <div className="grid gap-6 lg:grid-cols-[1fr_2fr]">
            <div className="flex flex-col gap-4">
              <div>
                <h3 className="mb-1.5 text-sm font-semibold">{t("periodization.calendar.scheduled")}</h3>
                {sessionsOn(day).length ? (
                  <ul className="flex flex-col gap-1 text-sm">
                    {sessionsOn(day).map((s) => (
                      <li key={s.id}>
                        <Link href={`/training/${s.id}`} className="text-primary hover:underline">
                          {fmtTime(s.starts_at)}–{fmtTime(s.ends_at)} {s.title ?? t("periodization.sessionKind.training")}
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-muted-foreground text-sm">{t("periodization.calendar.noSessions")}</p>
                )}
              </div>
              <div>
                <h3 className="mb-1.5 text-sm font-semibold">{t("periodization.calendar.planned")}</h3>
                {selPlanned.length ? (
                  <ul className="flex flex-col gap-2 text-sm">
                    {selPlanned.map((s, i) => (
                      <li key={i} className="bg-surface rounded p-2">
                        <p className="font-medium">
                          {t(`periodization.slot.${s.slot}`)} · {t(`periodization.sessionKind.${s.kind}`)} · {s.minutes}′
                          {s.joint ? (
                            <Badge tone="primary" className="ml-1">
                              {t("periodization.joint")}
                            </Badge>
                          ) : null}
                        </p>
                        <p className="text-muted-foreground text-xs">
                          {s.blocks.map((b) => `${t(`periodization.block.${b.kind}`)} ${b.minutes}′`).join(" · ")}
                        </p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-muted-foreground text-sm">{t("periodization.restDay")}</p>
                )}
              </div>
              {groupPaces.length ? (
                <div>
                  <h3 className="mb-1 text-sm font-semibold">{t("periodization.calendar.groupPaces")}</h3>
                  <p className="text-muted-foreground tabular text-xs">
                    {groupPaces.map((g) => `${g.name}: ${formatPace(g.pace)}`).join(" · ")}
                  </p>
                </div>
              ) : null}
            </div>

            <div>
              <h3 className="mb-1 text-sm font-semibold">{t("periodization.calendar.swimSets")}</h3>
              <p className="text-muted-foreground mb-3 text-xs">{t(`periodization.calendar.phaseGuide.${selWeek.phase}`)}</p>
              {(() => {
                const blocks = selPlanned.flatMap((s) =>
                  s.blocks
                    .filter((b) => SWIM_BLOCKS.has(b.kind) && b.zone)
                    .map((b) => ({ ...b, slot: s.slot, zone: b.zone as ZoneCode })),
                );
                if (!blocks.length) return <p className="text-muted-foreground text-sm">{t("periodization.calendar.noSwim")}</p>;
                return (
                  <div className="flex flex-col gap-3">
                    {blocks.map((b, i) => {
                      const s = suggestSet({ zone: b.zone, minutes: b.minutes }, selWeek.phase, profile, seedBase + i);
                      return s ? (
                        <SwimSetView
                          key={i}
                          title={`${t(`periodization.slot.${b.slot}`)} · ${t(`periodization.block.${b.kind}`)} (${b.minutes}′)`}
                          set={s.set}
                          minutes={s.minutes}
                          distance={s.distance}
                          groups={groupPaces}
                        />
                      ) : null;
                    })}
                  </div>
                );
              })()}
            </div>
          </div>
        )}
      </Card>
    </>
  );
}
