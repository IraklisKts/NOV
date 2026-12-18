import { getTranslations } from "next-intl/server";
import { Alert, PageHeader } from "@/components/ui/display";
import { getUserContext } from "@/lib/auth/context";
import { AthleteForm } from "@/features/athletes/components/athlete-form";

export async function generateMetadata() {
  return { title: (await getTranslations())("athletes.new") };
}

export default async function NewAthletePage() {
  const t = await getTranslations();
  const ctx = await getUserContext();
  const ts = ctx.activeTeamSeason;
  const teams = ctx.teamSeasons
    .filter((x) => x.canManage && x.seasonStatus !== "archived")
    .map((x) => ({ id: x.id, label: `${x.teamName} · ${x.seasonName}` }));

  return (
    <>
      <PageHeader title={t("athletes.new")} />
      {teams.length > 0 ? (
        <AthleteForm mode="create" teams={teams} defaultTeamId={teams.some((x) => x.id === ts?.id) ? ts?.id : undefined} />
      ) : (
        <Alert tone="warning">{t("errors.forbidden")}</Alert>
      )}
    </>
  );
}
