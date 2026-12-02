import { getTranslations } from "next-intl/server";
import { Download, Plus } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Alert, Card, CardTitle, EmptyState, PageHeader } from "@/components/ui/display";
import { getUserContext } from "@/lib/auth/context";
import { getAthletesNotOnRoster, getRoster } from "@/features/athletes/server/queries";
import { RosterTable } from "@/features/athletes/components/roster-table";
import { AddExistingAthlete } from "@/features/athletes/components/athlete-actions";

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
          <CardTitle>{t("team.addExisting")}</CardTitle>
          <AddExistingAthlete athletes={others} />
        </Card>
      ) : null}
    </>
  );
}
