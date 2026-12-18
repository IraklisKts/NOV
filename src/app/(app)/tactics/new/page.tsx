import { getTranslations } from "next-intl/server";
import { Alert, PageHeader } from "@/components/ui/display";
import { getUserContext } from "@/lib/auth/context";
import { getFolders } from "@/features/tactics/server/queries";
import { NewTacticForm } from "@/features/tactics/components/new-tactic-form";

export async function generateMetadata() {
  return { title: (await getTranslations())("tactics.new") };
}

export default async function NewTacticPage() {
  const [t, ctx] = await Promise.all([getTranslations(), getUserContext()]);
  const orgId = ctx.activeTeamSeason?.organizationId ?? ctx.organizations[0]?.id;
  const canCreate = ctx.teamSeasons.some((ts) => ts.canCoach || ts.roles.includes("analyst"));
  if (!orgId || !canCreate) return <Alert tone="warning">{t("errors.forbidden")}</Alert>;
  const folders = await getFolders(orgId);
  return (
    <>
      <PageHeader title={t("tactics.new")} />
      <NewTacticForm folders={folders} />
    </>
  );
}
