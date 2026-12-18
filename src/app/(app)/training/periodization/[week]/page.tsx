import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Card, CardTitle, EmptyState, PageHeader } from "@/components/ui/display";
import { getUserContext } from "@/lib/auth/context";
import { athensToIso } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import { TrainingTabs } from "@/features/training/components/training-tabs";
import { addDays, mondayOf, overlaps } from "@/features/periodization/domain/dates";
import { getMatchesBetween, getPeriodization, tracksOf } from "@/features/periodization/server/queries";
import { ContentBar, LoadMeter, PhaseBadge, ZoneBar } from "@/features/periodization/components/display";
import { WeekForm } from "@/features/periodization/components/week-form";
import { WeekSessions } from "@/features/periodization/components/week-sessions";

export async function generateMetadata() {
  return { title: (await getTranslations("periodization"))("title") };
}

export default async function PeriodizationWeekPage({ params }: { params: Promise<{ week: string }> }) {
  const [{ week: weekStart }, t, format, locale, ctx] = await Promise.all([
    params,
    getTranslations(),
    getFormatter(),
    getLocale(),
    getUserContext(),
  ]);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(weekStart) || mondayOf(weekStart) !== weekStart) notFound();
  const ts = ctx.activeTeamSeason;
  if (!ts) return <EmptyState title={t("dashboard.noTeam")} />;
  const p = await getPeriodization(ts.id);
  if (!p) notFound();

  const sunday = addDays(weekStart, 6);
  const tracks = tracksOf(p, locale);
  const competitionsOf = (trackId: string | null) =>
    p.targets
      .filter(
        (x) =>
          x.priority !== "C" &&
          (x.ageGroupId ?? p.ownAgeGroupId) === trackId &&
          overlaps(x.startsOn, x.endsOn, weekStart, sunday),
      )
      .map((x) => ({ startsOn: x.startsOn, endsOn: x.endsOn }));
  const own = p.weeks.find((w) => w.ageGroupId === p.ownAgeGroupId && w.weekStart === weekStart);
  const otherWeek = p.weeks.find((w) => w.ageGroupId !== p.ownAgeGroupId && w.weekStart === weekStart);
  const otherTrack = otherWeek ? tracks.find((tr) => tr.id === otherWeek.ageGroupId) : undefined;

  const supabase = await createClient();
  const weekMatches = await getMatchesBetween(
    ts.id,
    athensToIso(weekStart, "00:00"),
    athensToIso(addDays(weekStart, 7), "00:00"),
  );
  const { count } = await supabase
    .from("training_sessions")
    .select("id", { count: "exact", head: true })
    .eq("team_season_id", ts.id)
    .neq("status", "cancelled")
    .gte("starts_at", athensToIso(weekStart, "00:00"))
    .lt("starts_at", athensToIso(addDays(weekStart, 7), "00:00"));

  const fmtDay = (d: string) => format.dateTime(new Date(`${d}T12:00:00Z`), { day: "numeric", month: "long" });
  const weekTargets = p.targets.filter((x) => overlaps(x.startsOn, x.endsOn, weekStart, sunday));

  return (
    <>
      <PageHeader
        title={t("periodization.weekTitle", { date: fmtDay(weekStart) })}
        description={`${ts.teamName} · ${ts.seasonName}`}
        actions={
          <div className="flex gap-1">
            <Link
              href={`/training/periodization/${addDays(weekStart, -7)}`}
              className="border-border hover:bg-surface inline-flex size-9 items-center justify-center rounded-md border"
              aria-label={t("common.previous")}
            >
              <ChevronLeft className="size-4" />
            </Link>
            <Link
              href={`/training/periodization/${addDays(weekStart, 7)}`}
              className="border-border hover:bg-surface inline-flex size-9 items-center justify-center rounded-md border"
              aria-label={t("common.next")}
            >
              <ChevronRight className="size-4" />
            </Link>
          </div>
        }
      />
      <TrainingTabs />
      <Link href="/training/periodization" className="text-primary mb-4 inline-block text-sm hover:underline">
        ← {t("periodization.backToPlan")}
      </Link>

      {weekTargets.length ? (
        <p className="mb-4 text-sm">
          {weekTargets.map((x) => (
            <span key={x.id} className="mr-3 inline-block">
              <strong>{x.title}</strong> ({x.priority}) · {fmtDay(x.startsOn)}
            </span>
          ))}
        </p>
      ) : null}

      <div className="mb-6 grid gap-4 lg:grid-cols-2">
        {tracks.map((tr) => {
          const w = p.weeks.find((x) => x.ageGroupId === tr.id && x.weekStart === weekStart);
          return (
            <Card key={tr.id}>
              <CardTitle>{tr.name}</CardTitle>
              {!w ? (
                <p className="text-muted-foreground text-sm">{t("periodization.noWeekPlan")}</p>
              ) : (
                <>
                  <div className="mb-4 flex flex-col gap-2 text-sm">
                    <span className="flex flex-wrap items-center gap-2">
                      <PhaseBadge phase={w.phase} />
                      <LoadMeter load={w.load} />
                      {w.isManual ? <span className="text-muted-foreground text-xs">{t("periodization.manual")}</span> : null}
                    </span>
                    <span className="flex items-center gap-2 text-xs">
                      <span className="text-muted-foreground w-36">{t("periodization.zoneSplit")}</span>
                      <ZoneBar zones={w.zones} className="h-2.5 flex-1" />
                    </span>
                    <span className="flex items-center gap-2 text-xs">
                      <span className="text-muted-foreground w-36">{t("periodization.contentSplit")}</span>
                      <ContentBar content={w.content} className="h-2.5 flex-1" />
                    </span>
                  </div>
                  {ts.canManage ? (
                    <details>
                      <summary className="text-primary cursor-pointer text-sm font-medium">{t("periodization.editWeek")}</summary>
                      <div className="mt-3">
                        <WeekForm key={JSON.stringify(w)} idPrefix={`w-${tr.id}`} week={w} />
                      </div>
                    </details>
                  ) : w.notes ? (
                    <p className="text-sm">{w.notes}</p>
                  ) : null}
                </>
              )}
            </Card>
          );
        })}
      </div>

      <Card>
        <CardTitle>{t("periodization.sessions")}</CardTitle>
        <p className="text-muted-foreground mb-4 text-xs">{t("periodization.sessionsHint")}</p>
        {!own ? (
          <p className="text-muted-foreground text-sm">{t("errors.noPlannedWeek")}</p>
        ) : (
          <WeekSessions
            weekStart={weekStart}
            primary={{
              phase: own.phase,
              load: own.load,
              content: own.content,
              competitions: competitionsOf(p.ownAgeGroupId),
              matches: weekMatches.map((m) => m.date),
            }}
            secondary={
              otherWeek && otherTrack
                ? { name: otherTrack.name, phase: otherWeek.phase, competitions: competitionsOf(otherWeek.ageGroupId) }
                : null
            }
            canCreate={ts.canCoach}
            existingSessions={count ?? 0}
          />
        )}
      </Card>
    </>
  );
}
