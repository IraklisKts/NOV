import { getTranslations } from "next-intl/server";
import { Alert, PageHeader } from "@/components/ui/display";
import { getUserContext } from "@/lib/auth/context";
import { MatchForm } from "@/features/matches/components/match-form";
import { getMatchFormOptions } from "@/features/matches/server/form-options";

export async function generateMetadata() {
  return { title: (await getTranslations())("matches.new") };
}

export default async function NewMatchPage() {
  const [t, ctx] = await Promise.all([getTranslations(), getUserContext()]);
  const ts = ctx.activeTeamSeason;
  if (!ts?.canManage) return <Alert tone="warning">{t("errors.forbidden")}</Alert>;
  const options = await getMatchFormOptions(ts);
  return (
    <>
      <PageHeader title={t("matches.new")} description={`${ts.teamName} · ${ts.seasonName}`} />
      <MatchForm {...options} />
    </>
  );
}
