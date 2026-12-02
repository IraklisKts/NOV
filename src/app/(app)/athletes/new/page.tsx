import { getTranslations } from "next-intl/server";
import { Alert, PageHeader } from "@/components/ui/display";
import { getUserContext } from "@/lib/auth/context";
import { AthleteForm } from "@/features/athletes/components/athlete-form";

export default async function NewAthletePage() {
  const t = await getTranslations();
  const ctx = await getUserContext();
  const ts = ctx.activeTeamSeason;

  return (
    <>
      <PageHeader title={t("athletes.new")} description={ts ? `${ts.teamName} · ${ts.seasonName}` : undefined} />
      {ts?.canManage ? <AthleteForm mode="create" /> : <Alert tone="warning">{t("errors.forbidden")}</Alert>}
    </>
  );
}
