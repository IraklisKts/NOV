import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { BarChart3, ClipboardList, Pencil, Radio } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Badge, Card, CardTitle, PageHeader } from "@/components/ui/display";
import { getUserContext } from "@/lib/auth/context";
import { getMatch, getMatchPlan } from "@/features/matches/server/queries";
import { ResultForm } from "@/features/matches/components/match-form";

export async function generateMetadata() {
  return { title: (await getTranslations())("matches.title") };
}

export default async function MatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [t, format, ctx, match] = await Promise.all([getTranslations(), getFormatter(), getUserContext(), getMatch(id)]);
  if (!match) notFound();
  const plan = await getMatchPlan(id);
  const access = ctx.teamSeasons.find((ts) => ts.id === match.team_season_id);
  const opp = match.opponent?.team_name ? `${match.opponent.club_name} — ${match.opponent.team_name}` : match.opponent?.club_name;
  const c = match.competition;

  return (
    <>
      <PageHeader
        title={`${t("matches.vs")} ${opp ?? ""}`}
        description={
          <>
            {format.dateTime(new Date(match.starts_at), "dateTime")} · {match.is_home ? t("matches.home") : t("matches.away")}
            {match.venue?.name ? ` · ${match.venue.name}` : match.venue_text ? ` · ${match.venue_text}` : ""}
          </>
        }
        actions={
          <>
            <Badge tone={match.status === "finished" ? "success" : "primary"}>{t(`matchStatus.${match.status}`)}</Badge>
            {access?.canManage ? (
              <ButtonLink href={`/matches/${id}/edit`} variant="secondary" size="sm">
                <Pencil aria-hidden /> {t("common.edit")}
              </ButtonLink>
            ) : null}
            <ButtonLink href={`/matches/${id}/prepare`} size="sm">
              <ClipboardList aria-hidden /> {t("matches.prepare")}
            </ButtonLink>
            {(access?.canCoach || access?.roles.includes("analyst")) && match.stats_status !== "verified" ? (
              <ButtonLink href={`/matches/${id}/live`} variant="secondary" size="sm">
                <Radio aria-hidden /> {t("review.liveLink")}
              </ButtonLink>
            ) : null}
            {match.stats_status !== "not_tracked" ? (
              <ButtonLink href={`/matches/${id}/review`} variant="secondary" size="sm">
                <BarChart3 aria-hidden /> {t(`review.stats.${match.stats_status}`)}
              </ButtonLink>
            ) : null}
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardTitle>{t("matches.result")}</CardTitle>
          {access?.canCoach || access?.roles.includes("analyst") ? (
            <ResultForm
              matchId={id}
              defaultValues={{ status: match.status, own_score: match.own_score, opponent_score: match.opponent_score }}
            />
          ) : (
            <p className="tabular text-3xl font-semibold">
              {match.own_score ?? "–"} : {match.opponent_score ?? "–"}
            </p>
          )}
        </Card>

        <Card>
          <CardTitle>{t("matches.competition")}</CardTitle>
          {c ? (
            <div className="flex flex-col gap-1 text-sm">
              <p className="font-medium">
                {c.name}
                {match.round_label ? ` · ${match.round_label}` : ""}
              </p>
              <p className="text-muted-foreground">
                {t("prep.rulesSummary", {
                  min: c.roster_min,
                  max: c.roster_max,
                  field: c.field_players,
                  capMin: c.cap_number_min,
                  capMax: c.cap_number_max,
                  gkCaps: c.goalkeeper_caps.join(", ") || "—",
                })}
              </p>
              <p className="text-muted-foreground">
                {c.periods} × {Math.round(c.period_seconds / 60)}′ · {t(`overtimeRule.${c.overtime_rule}`)}
              </p>
              {c.rules_notes ? <p className="text-muted-foreground text-xs">{c.rules_notes}</p> : null}
            </div>
          ) : null}
          <p className="mt-3 text-sm">
            {t("matches.planStatus")}:{" "}
            <Badge tone={plan?.status === "final" ? "success" : plan ? "info" : "neutral"}>
              {plan ? t(`prep.${plan.status}`) : t("matches.noPlan")}
            </Badge>
          </p>
        </Card>
      </div>

      {match.notes ? (
        <Card className="mt-6">
          <CardTitle>{t("common.notes")}</CardTitle>
          <p className="text-sm whitespace-pre-line">{match.notes}</p>
        </Card>
      ) : null}
    </>
  );
}
