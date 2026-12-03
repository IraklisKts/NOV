import { getLocale, getTranslations } from "next-intl/server";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/display";
import { getUserContext, isOrgAdmin } from "@/lib/auth/context";
import { getErgoTests, getTargets, getTeamAgeGroup } from "@/features/ergometrics/server/queries";
import { TestCatalog } from "@/features/ergometrics/components/test-catalog";

export async function generateMetadata() {
  return { title: (await getTranslations("ergo"))("catalog") };
}

export default async function ErgoTestsPage() {
  const [t, ctx] = await Promise.all([getTranslations(), getUserContext()]);
  const ts = ctx.activeTeamSeason;
  if (!ts) return <EmptyState title={t("dashboard.noTeam")} />;
  const [tests, ageGroup, locale] = await Promise.all([
    getErgoTests(ts.organizationId, true),
    getTeamAgeGroup(ts.id),
    getLocale(),
  ]);
  const targets = await getTargets(ageGroup?.id);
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
      <TestCatalog
        tests={tests}
        canEdit={canEdit}
        targets={targets}
        ageGroup={ageGroup ? { id: ageGroup.id, name: locale === "en" ? ageGroup.name_en : ageGroup.name_el } : null}
      />
      {ageGroup ? <p className="text-muted-foreground mt-3 text-xs">{t("ergo.targetsHelp")}</p> : null}
    </>
  );
}
