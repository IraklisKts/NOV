import { getTranslations } from "next-intl/server";
import { Alert, PageHeader } from "@/components/ui/display";
import { getUserContext } from "@/lib/auth/context";
import { getDrillOptions } from "@/features/training/planner/queries";
import { TemplateEditor } from "@/features/training/planner/template-editor";

export async function generateMetadata() {
  return { title: (await getTranslations())("planner.newTemplate") };
}

export default async function NewTemplatePage() {
  const [t, ctx] = await Promise.all([getTranslations(), getUserContext()]);
  const orgId = ctx.activeTeamSeason?.organizationId ?? ctx.organizations[0]?.id;
  if (!orgId || !ctx.teamSeasons.some((ts) => ts.canCoach)) return <Alert tone="warning">{t("errors.forbidden")}</Alert>;
  const drills = await getDrillOptions(orgId);
  return (
    <>
      <PageHeader title={t("planner.newTemplate")} />
      <TemplateEditor drills={drills} canEdit />
    </>
  );
}
