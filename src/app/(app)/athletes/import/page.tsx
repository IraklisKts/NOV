import { getTranslations } from "next-intl/server";
import { Alert, EmptyState, PageHeader } from "@/components/ui/display";
import { getUserContext, isOrgAdmin } from "@/lib/auth/context";
import { CsvImport } from "@/features/athletes/components/csv-import";

export async function generateMetadata() {
  return { title: (await getTranslations("import"))("title") };
}

export default async function ImportAthletesPage() {
  const [t, ctx] = await Promise.all([getTranslations(), getUserContext()]);
  const ts = ctx.activeTeamSeason;
  if (!ts) return <EmptyState title={t("dashboard.noTeam")} />;
  const label = `${ts.teamName} · ${ts.seasonName}`;
  return (
    <>
      <PageHeader title={t("import.title")} description={label} />
      {isOrgAdmin(ctx, ts.organizationId) ? (
        <CsvImport teamLabel={label} />
      ) : (
        <Alert tone="warning">{t("import.adminOnly")}</Alert>
      )}
    </>
  );
}
