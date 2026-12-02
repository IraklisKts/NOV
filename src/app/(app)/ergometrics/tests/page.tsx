import { getTranslations } from "next-intl/server";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/display";
import { getUserContext, isOrgAdmin } from "@/lib/auth/context";
import { getErgoTests } from "@/features/ergometrics/server/queries";
import { TestCatalog } from "@/features/ergometrics/components/test-catalog";

export async function generateMetadata() {
  return { title: (await getTranslations("ergo"))("catalog") };
}

export default async function ErgoTestsPage() {
  const [t, ctx] = await Promise.all([getTranslations(), getUserContext()]);
  const ts = ctx.activeTeamSeason;
  if (!ts) return <EmptyState title={t("dashboard.noTeam")} />;
  const tests = await getErgoTests(ts.organizationId, true);
  // Mirrors the RLS policy: head coaches (any team of the club) and club admins.
  const canEdit =
    isOrgAdmin(ctx, ts.organizationId) ||
    ctx.teamSeasons.some((x) => x.organizationId === ts.organizationId && x.roles.includes("head_coach"));
  return (
    <>
      <PageHeader
        title={t("ergo.catalog")}
        description={t("ergo.catalogDescription")}
        actions={
          <ButtonLink href="/ergometrics" variant="secondary">
            {t("common.back")}
          </ButtonLink>
        }
      />
      <TestCatalog tests={tests} canEdit={canEdit} />
    </>
  );
}
