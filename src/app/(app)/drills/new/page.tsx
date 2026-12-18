import { getTranslations } from "next-intl/server";
import { EmptyState, PageHeader } from "@/components/ui/display";
import { getUserContext } from "@/lib/auth/context";
import { getDrillCategories } from "@/features/drills/server/queries";
import { DrillForm } from "@/features/drills/components/drill-form";

export async function generateMetadata() {
  return { title: (await getTranslations())("drills.new") };
}

export default async function NewDrillPage() {
  const [t, ctx] = await Promise.all([getTranslations(), getUserContext()]);
  const orgId = ctx.activeTeamSeason?.organizationId ?? ctx.organizations[0]?.id;
  if (!orgId) return <EmptyState title={t("dashboard.noTeam")} />;
  const categories = await getDrillCategories(orgId);
  return (
    <>
      <PageHeader title={t("drills.new")} />
      <DrillForm categories={categories} />
    </>
  );
}
