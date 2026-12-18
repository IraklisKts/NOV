import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Alert, PageHeader } from "@/components/ui/display";
import { getUserContext } from "@/lib/auth/context";
import { isoToAthens } from "@/lib/dates";
import { getMatch } from "@/features/matches/server/queries";
import { MatchForm } from "@/features/matches/components/match-form";
import { getMatchFormOptions } from "@/features/matches/server/form-options";

export async function generateMetadata() {
  return { title: (await getTranslations())("matches.edit") };
}

export default async function EditMatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [t, ctx, match] = await Promise.all([getTranslations(), getUserContext(), getMatch(id)]);
  if (!match) notFound();
  const access = ctx.teamSeasons.find((ts) => ts.id === match.team_season_id);
  if (!access?.canManage) return <Alert tone="warning">{t("errors.forbidden")}</Alert>;
  const options = await getMatchFormOptions(access);
  const local = isoToAthens(match.starts_at);

  return (
    <>
      <PageHeader title={t("matches.edit")} />
      <MatchForm
        {...options}
        matchId={id}
        defaultValues={{
          opponent_id: match.opponent_id,
          competition_id: match.competition_id,
          round_label: match.round_label ?? "",
          date: local.date,
          time: local.time,
          is_home: match.is_home,
          venue_id: match.venue_id,
          venue_text: match.venue_text ?? "",
          notes: match.notes ?? "",
        }}
      />
    </>
  );
}
