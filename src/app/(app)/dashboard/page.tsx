import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { CalendarPlus, Trophy, UserPlus } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Badge, Card, CardTitle, EmptyState, PageHeader, StatCard } from "@/components/ui/display";
import { getUserContext, isOrgAdmin } from "@/lib/auth/context";
import { getAnnouncements } from "@/features/announcements/server/queries";
import { AnnouncementList } from "@/features/announcements/components/announcement-list";
import { createClient } from "@/lib/supabase/server";
import { getRoster } from "@/features/athletes/server/queries";
import { getAttendanceRecords, getSessionsBetween } from "@/features/training/server/queries";
import { getMatches } from "@/features/matches/server/queries";
import { currentSession } from "@/features/training/domain/session-flow";
import { attendanceRate } from "@/features/training/domain/attendance";
import { getDashboardAlerts } from "@/features/dashboard/server/alerts";
import { NowCard } from "@/features/dashboard/components/now-card";
import { AlertsCard } from "@/features/dashboard/components/alerts-card";
import { athensToday } from "@/lib/dates";
import { getCompetitionPhases } from "@/features/competitions/server/queries";
import { noticeDaysOf, phasesToNotice, upcomingPhases } from "@/features/competitions/domain/phases";
import { CompetitionNotice } from "@/features/competitions/components/phase-list";

export async function generateMetadata() {
  return { title: (await getTranslations("dashboard"))("title") };
}

export default async function DashboardPage() {
  const [t, format, ctx] = await Promise.all([getTranslations(), getFormatter(), getUserContext()]);
  const ts = ctx.activeTeamSeason;
  if (!ts) {
    return (
      <>
        <PageHeader title={t("dashboard.welcome", { name: ctx.fullName })} />
        <EmptyState title={t("dashboard.noTeam")} />
      </>
    );
  }

  const now = new Date();
  // From a few hours back, so a session that has started or just ended is still here
  const recent = new Date(now.getTime() - 6 * 3600_000).toISOString();
  const in14 = new Date(now.getTime() + 14 * 86400_000).toISOString();
  const ago30 = new Date(now.getTime() - 30 * 86400_000).toISOString();
  const supabase = await createClient();

  const [roster, sessions, matches, attendance, staffRes, announcements, alerts, phases] = await Promise.all([
    getRoster(ts.id),
    getSessionsBetween(ts.id, recent, in14),
    getMatches(ts.id),
    getAttendanceRecords(ts.id, ago30, now.toISOString()),
    supabase.from("team_staff").select("role, ends_on, user:profiles(full_name)").eq("team_season_id", ts.id).is("ends_on", null),
    getAnnouncements(ts.organizationId, 3),
    // Alerts are a coach to-do list; other roles don't see them.
    ts.canCoach ? getDashboardAlerts(ts.id) : Promise.resolve(null),
    getCompetitionPhases(ts.id),
  ]);

  const upcomingSessions = sessions.filter((s) => s.status === "scheduled" && new Date(s.starts_at) >= now).slice(0, 5);
  const current = currentSession(sessions, now);
  const upcomingMatches = matches.filter((m) => new Date(m.starts_at) >= now && m.status === "scheduled").slice(0, 3);
  const results = matches
    .filter((m) => m.status === "finished" && m.own_score != null)
    .slice(-3)
    .reverse();
  const counts = { present: 0, late: 0, absent: 0, excused: 0 };
  for (const a of attendance) if (a.session?.status !== "cancelled") counts[a.status] += 1;
  const rate = attendanceRate(counts);
  const nextSession = upcomingSessions[0];
  const nextMatch = upcomingMatches[0];
  // Competition phases: reminder from N days before (club setting) and the next one,
  // shown even before the opponents are known
  const today = athensToday();
  const noticeDays = noticeDaysOf(ctx.organizations.find((o) => o.id === ts.organizationId)?.settings);
  const notice = phasesToNotice(phases, today, noticeDays);
  const nextPhase = upcomingPhases(phases, today)[0];
  const phaseFirst = nextPhase && (!nextMatch || nextPhase.startsOn < nextMatch.starts_at.slice(0, 10));
  const phaseDate = (date: string) => new Date(`${date}T12:00:00Z`);

  return (
    <>
      <PageHeader
        title={t("dashboard.welcome", { name: ctx.fullName.split(" ")[0] })}
        description={`${ts.teamName} · ${ts.seasonName}`}
      />

      {current ? <NowCard session={current.session} phase={current.phase} canCoach={Boolean(ts.canCoach)} /> : null}

      <CompetitionNotice phases={notice} noticeDays={noticeDays} />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label={t("dashboard.athletes")} value={roster.filter((r) => r.athlete.status !== "left_club").length} />
        <StatCard
          label={t("dashboard.nextSession")}
          value={nextSession ? format.dateTime(new Date(nextSession.starts_at), "weekday") : t("common.none")}
          hint={nextSession ? format.dateTime(new Date(nextSession.starts_at), "time") : t("dashboard.noUpcoming")}
        />
        <StatCard
          label={t("dashboard.nextMatch")}
          value={
            phaseFirst
              ? format.dateTime(phaseDate(nextPhase.startsOn), { weekday: "short", day: "numeric", month: "short" })
              : nextMatch
                ? format.dateTime(new Date(nextMatch.starts_at), "weekday")
                : t("common.none")
          }
          hint={
            phaseFirst
              ? `${nextPhase.title} · ${t("competitions.opponentTbd")}`
              : nextMatch
                ? (nextMatch.opponent?.short_name ?? nextMatch.opponent?.club_name)
                : t("dashboard.noUpcoming")
          }
        />
        <StatCard
          label={t("dashboard.attendance30")}
          value={rate.rate == null ? t("common.none") : format.number(rate.rate, { style: "percent" })}
          hint={rate.rate == null ? t("dashboard.noData") : `${rate.attended}/${rate.total}`}
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        {alerts ? <AlertsCard alerts={alerts} /> : null}
        <Card className="lg:col-span-2">
          <CardTitle>{t("dashboard.upcomingSessions")}</CardTitle>
          {upcomingSessions.length === 0 ? (
            <p className="text-muted-foreground text-sm">{t("dashboard.noUpcoming")}</p>
          ) : (
            <ul className="divide-border flex flex-col divide-y">
              {upcomingSessions.map((s) => (
                <li key={s.id}>
                  <Link
                    href={`/training/${s.id}`}
                    className="hover:text-primary flex items-center justify-between gap-3 py-2 text-sm"
                  >
                    <span className="tabular">
                      {format.dateTime(new Date(s.starts_at), "weekday")} · {format.dateTime(new Date(s.starts_at), "time")}–
                      {format.dateTime(new Date(s.ends_at), "time")}
                    </span>
                    <span className="text-muted-foreground truncate">{s.title ?? s.venue?.name}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardTitle>{t("dashboard.quickActions")}</CardTitle>
          <div className="flex flex-col gap-2">
            {ts.canCoach ? (
              <ButtonLink href="/training/new" variant="secondary">
                <CalendarPlus aria-hidden /> {t("dashboard.newSession")}
              </ButtonLink>
            ) : null}
            {ts.canManage ? (
              <>
                <ButtonLink href="/matches/new" variant="secondary">
                  <Trophy aria-hidden /> {t("dashboard.newMatch")}
                </ButtonLink>
                <ButtonLink href="/athletes/new" variant="secondary">
                  <UserPlus aria-hidden /> {t("dashboard.newAthlete")}
                </ButtonLink>
              </>
            ) : null}
          </div>
          <CardTitle className="mt-6">{t("team.staff")}</CardTitle>
          <ul className="flex flex-col gap-1 text-sm">
            {(staffRes.data ?? []).map((s, i) => (
              <li key={i}>
                {s.user?.full_name} · <span className="text-muted-foreground">{t(`staffRole.${s.role}`)}</span>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="lg:col-span-2">
          <CardTitle>{t("dashboard.upcomingMatches")}</CardTitle>
          {upcomingMatches.length === 0 ? (
            <p className="text-muted-foreground text-sm">{t("dashboard.noUpcoming")}</p>
          ) : (
            <ul className="divide-border flex flex-col divide-y">
              {upcomingMatches.map((m) => {
                const plan = m.plans?.some((p) => p.status === "final") ? "final" : m.plans?.[0]?.status;
                return (
                  <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                    <Link href={`/matches/${m.id}`} className="hover:text-primary">
                      <span className="tabular">{format.dateTime(new Date(m.starts_at), "dateTime")}</span> · {t("matches.vs")}{" "}
                      {m.opponent?.short_name ?? m.opponent?.club_name}
                    </Link>
                    <Link href={`/matches/${m.id}/prepare`}>
                      <Badge tone={plan === "final" ? "success" : plan ? "info" : "warning"}>
                        {plan ? t(`prep.${plan}`) : t("matches.noPlan")}
                      </Badge>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card>
          <CardTitle>{t("dashboard.recentResults")}</CardTitle>
          {results.length === 0 ? (
            <p className="text-muted-foreground text-sm">{t("dashboard.noData")}</p>
          ) : (
            <ul className="flex flex-col gap-2 text-sm">
              {results.map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-2">
                  <Link href={`/matches/${m.id}`} className="hover:text-primary truncate">
                    {m.opponent?.short_name ?? m.opponent?.club_name}
                  </Link>
                  <Badge
                    tone={m.own_score! > m.opponent_score! ? "success" : m.own_score! < m.opponent_score! ? "danger" : "neutral"}
                    className="tabular"
                  >
                    {m.own_score} – {m.opponent_score}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card className="lg:col-span-3">
          <div className="mb-3 flex items-center justify-between">
            <CardTitle className="mb-0">{t("dashboard.announcements")}</CardTitle>
            <Link href="/announcements" className="text-primary text-sm hover:underline">
              {t("common.all")} →
            </Link>
          </div>
          <AnnouncementList items={announcements} userId={ctx.userId} isAdmin={isOrgAdmin(ctx, ts.organizationId)} compact />
        </Card>
      </div>
    </>
  );
}
