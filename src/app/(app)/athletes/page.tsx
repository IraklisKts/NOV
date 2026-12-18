import { getTranslations } from "next-intl/server";
import { Download, Plus, Upload } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Alert, Card, CardTitle, EmptyState, PageHeader } from "@/components/ui/display";
import { getUserContext, isOrgAdmin } from "@/lib/auth/context";
import { getAthletesNotOnRoster, getRoster } from "@/features/athletes/server/queries";
import { RosterTable } from "@/features/athletes/components/roster-table";
import { TeamPicker } from "@/features/athletes/components/team-moves";

export async function generateMetadata() {
  return { title: (await getTranslations("athletes"))("title") };
}

export default async function AthletesPage() {
  const t = await getTranslations();
  const ctx = await getUserContext();
  const ts = ctx.activeTeamSeason;
  if (!ts) return <EmptyState title={t("dashboard.noTeam")} />;

  const [roster, others] = await Promise.all([
    getRoster(ts.id),
    ts.canManage ? getAthletesNotOnRoster(ts.id, ts.organizationId) : Promise.resolve([]),
  ]);

  return (
    <>
      <PageHeader
        title={t("athletes.title")}
        description={`${ts.teamName} · ${ts.seasonName}`}
        actions={
          <>
            <ButtonLink href="/athletes/export" variant="secondary" prefetch={false}>
              <Download aria-hidden /> {t("common.exportCsv")}
            </ButtonLink>
            {isOrgAdmin(ctx, ts.organizationId) ? (
              <ButtonLink href="/athletes/import" variant="secondary">
                <Upload aria-hidden /> {t("import.button")}
              </ButtonLink>
            ) : null}
            {ts.canManage ? (
              <ButtonLink href="/athletes/new">
                <Plus aria-hidden /> {t("athletes.new")}
              </ButtonLink>
            ) : null}
          </>
        }
      />
      {ts.seasonStatus === "archived" ? (
        <div className="mb-4">
          <Alert tone="info">{t("common.archivedSeason")}</Alert>
        </div>
      ) : null}
      <RosterTable rows={roster} />
      {ts.canManage && others.length > 0 ? (
        <Card className="mt-6">
          <CardTitle>{t("team.addOrMove")}</CardTitle>
          <TeamPicker teamSeasonId={ts.id} teamName={ts.teamName} athletes={others} />
        </Card>
      ) : null}
    </>
  );
}
