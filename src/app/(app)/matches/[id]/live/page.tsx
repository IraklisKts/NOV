import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ClipboardCheck } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Alert, Card, PageHeader } from "@/components/ui/display";
import { getUserContext } from "@/lib/auth/context";
import { getMatch } from "@/features/matches/server/queries";
import { getMatchEvents, getMatchRoster } from "@/features/live/server/queries";
import { LivePadLoader } from "@/features/live/components/live-pad-loader";
import { StartLiveButton } from "@/features/live/components/live-controls";

export async function generateMetadata() {
  return { title: (await getTranslations("live"))("title") };
}

export default async function LivePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [t, ctx, match] = await Promise.all([getTranslations(), getUserContext(), getMatch(id)]);
  if (!match || !match.competition) notFound();
  const access = ctx.teamSeasons.find((ts) => ts.id === match.team_season_id);
  const canRecord = Boolean(access?.canCoach || access?.roles.includes("analyst"));
  const [roster, events] = await Promise.all([getMatchRoster(id), getMatchEvents(id)]);
  const opponent = match.opponent?.short_name ?? match.opponent?.club_name ?? "";
  const verified = match.stats_status === "verified";

  return (
    <>
      <PageHeader
        title={`${t("live.title")}: ${t("matches.vs")} ${opponent}`}
        actions={
          <ButtonLink href={`/matches/${id}/review`} variant="secondary" size="sm">
            <ClipboardCheck aria-hidden /> {t("live.review")}
          </ButtonLink>
        }
      />
      {!canRecord ? (
        <Alert tone="warning">{t("errors.forbidden")}</Alert>
      ) : verified ? (
        <Alert tone="info">{t("live.verifiedLocked")}</Alert>
      ) : roster.length === 0 ? (
        <Card className="flex flex-col gap-3">
          <p className="text-sm">{t("live.startHelp")}</p>
          <StartLiveButton matchId={id} />
          <ButtonLink href={`/matches/${id}/prepare`} variant="link" className="self-start px-0">
            {t("live.goToPrepare")}
          </ButtonLink>
        </Card>
      ) : (
        <LivePadLoader
          matchId={id}
          opponentName={opponent}
          periods={match.competition.periods}
          periodSeconds={match.competition.period_seconds}
          poolLength={25} // shot-location picker; 25 m covers both standard pools (only half is shown)
          roster={roster.map((r) => ({
            athleteId: r.athlete_id,
            cap: r.cap_number,
            name: r.athlete ? `${r.athlete.first_name} ${r.athlete.last_name}` : "",
            isGoalkeeper: r.is_goalkeeper,
            isStarter: r.is_starter,
          }))}
          initialEvents={events.map((e) => ({
            ...e,
            location_x: e.location_x == null ? null : Number(e.location_x),
            location_y: e.location_y == null ? null : Number(e.location_y),
            client_created_at: e.client_created_at ?? e.created_at,
          }))}
        />
      )}
    </>
  );
}
