import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Radio } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Alert, Badge, Card, CardTitle, PageHeader, Table, Td, Th } from "@/components/ui/display";
import { getUserContext } from "@/lib/auth/context";
import { getMatch } from "@/features/matches/server/queries";
import { getMatchEvents, getMatchRoster } from "@/features/live/server/queries";
import { VerifyButtons } from "@/features/live/components/live-controls";
import { VoidEventButton } from "@/features/live/components/void-event-button";
import { liveScore, playerStats, type StatEvent } from "@/features/analytics/domain/stats";
import { GoalkeeperStatsTable, PlayerStatsTable } from "@/features/analytics/components/stat-tables";

export async function generateMetadata() {
  return { title: (await getTranslations("review"))("title") };
}

const statusTone = { not_tracked: "neutral", in_progress: "warning", pending_review: "info", verified: "success" } as const;

export default async function ReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [t, ctx, match] = await Promise.all([getTranslations(), getUserContext(), getMatch(id)]);
  if (!match) notFound();
  const access = ctx.teamSeasons.find((ts) => ts.id === match.team_season_id);
  const canRecord = Boolean(access?.canCoach || access?.roles.includes("analyst"));
  const canVerify = Boolean(access?.canManage || (access?.roles.includes("analyst") && access.seasonStatus !== "archived"));
  const [roster, events] = await Promise.all([getMatchRoster(id), getMatchEvents(id)]);
  const verified = match.stats_status === "verified";
  const opponent = match.opponent?.short_name ?? match.opponent?.club_name ?? "";

  const cap = new Map(roster.map((r) => [r.athlete_id, r.cap_number]));
  const athletes = roster.map((r) => ({
    id: r.athlete_id,
    cap: r.cap_number,
    name: r.athlete ? `${r.athlete.first_name} ${r.athlete.last_name}` : "",
  }));
  const statEvents = events.map((e) => ({ ...e, location_x: null, location_y: null })) as StatEvent[];
  const { players, goalkeepers } = playerStats(
    statEvents,
    roster.map((r) => ({ match_id: id, athlete_id: r.athlete_id, is_goalkeeper: r.is_goalkeeper })),
  );
  const score = liveScore(statEvents);
  const who = (aid: string | null) => (aid ? `#${cap.get(aid) ?? "?"}` : "");
  const mmss = (s: number | null) => (s == null ? "" : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`);
  const describe = (e: (typeof events)[number]) => {
    const key =
      e.type === "shot"
        ? e.side === "own"
          ? { goal: "goal", saved: "saved", missed: "missed", post: "missed", blocked: "blocked" }[e.shot_outcome!]
          : { goal: "oppGoal", saved: "oppSaved", missed: "oppMissed", post: "oppMissed", blocked: "oppBlocked" }[e.shot_outcome!]
        : e.type === "exclusion"
          ? e.side === "own"
            ? "exclusion"
            : "exclusionEarned"
          : e.type === "penalty_foul"
            ? "penaltyEarned"
            : e.type === "timeout"
              ? e.side === "own"
                ? "timeout"
                : "oppTimeout"
              : e.type === "goalkeeper_change"
                ? "goalkeeperChange"
                : e.type;
    return t(`live.action.${key}` as "live.action.goal");
  };

  return (
    <>
      <PageHeader
        title={`${t("review.title")}: ${t("matches.vs")} ${opponent}`}
        description={
          <span className="tabular">
            ΝΟΒ {score.own} – {score.opp} {opponent}
          </span>
        }
        actions={
          <>
            <Badge tone={statusTone[match.stats_status]}>{t(`review.stats.${match.stats_status}`)}</Badge>
            {canRecord && !verified ? (
              <ButtonLink href={`/matches/${id}/live`} variant="secondary" size="sm">
                <Radio aria-hidden /> {t("review.liveLink")}
              </ButtonLink>
            ) : null}
          </>
        }
      />

      {canVerify && match.stats_status !== "not_tracked" ? (
        <Card className="mb-6 flex flex-col gap-3">
          <p className="text-muted-foreground text-sm">{t("review.verifyHelp")}</p>
          <VerifyButtons matchId={id} verified={verified} />
        </Card>
      ) : null}
      {!verified && events.length > 0 ? (
        <div className="mb-4">
          <Alert tone="warning">{t("review.provisional")}</Alert>
        </div>
      ) : null}

      <Card className="mb-6">
        <CardTitle>{t("review.boxScore")}</CardTitle>
        <div className="flex flex-col gap-4">
          <PlayerStatsTable
            rows={players.filter(
              (p) => p.shots + p.steals + p.turnovers + p.exclusions + p.exclusionsEarned + p.assists + p.blocks > 0,
            )}
            athletes={athletes}
          />
          <GoalkeeperStatsTable rows={goalkeepers.filter((g) => g.shotsFaced + g.penaltiesFaced > 0)} athletes={athletes} />
        </div>
      </Card>

      <Card>
        <CardTitle>{t("review.events")}</CardTitle>
        {events.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t("review.noEvents")}</p>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>{t("live.periodLabel")}</Th>
                <Th>{t("live.clock")}</Th>
                <Th>{t("common.details")}</Th>
                <Th>{t("live.situationLabel")}</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {events.map((e) => (
                <tr key={e.id} className={e.voided_at ? "text-muted-foreground line-through" : undefined}>
                  <Td className="tabular">{e.period === 9 ? t("live.shootout") : e.period}</Td>
                  <Td className="tabular">{mmss(e.clock_seconds)}</Td>
                  <Td className={e.side === "opponent" ? "text-danger" : undefined}>
                    {describe(e)} {who(e.actor_athlete_id)}
                    {e.secondary_athlete_id ? ` · ${who(e.secondary_athlete_id)}` : ""}
                    {e.void_reason ? <span className="ml-2 text-xs no-underline">({e.void_reason})</span> : null}
                  </Td>
                  <Td>{e.situation && e.situation !== "even" ? t(`live.situation.${e.situation}`) : ""}</Td>
                  <Td className="text-right">
                    {e.voided_at ? (
                      <Badge>{t("review.voided")}</Badge>
                    ) : canRecord && !verified ? (
                      <VoidEventButton eventId={e.id} />
                    ) : null}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
