import { TrainingTabs } from "@/features/training/components/training-tabs";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Plus } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Badge, EmptyState, PageHeader } from "@/components/ui/display";
import { getUserContext } from "@/lib/auth/context";
import { getTemplates } from "@/features/training/planner/queries";
import { totalMinutes } from "@/features/training/planner/schemas";

export async function generateMetadata() {
  return { title: (await getTranslations("planner"))("templates") };
}

export default async function PlansPage() {
  const [t, ctx] = await Promise.all([getTranslations(), getUserContext()]);
  const orgId = ctx.activeTeamSeason?.organizationId ?? ctx.organizations[0]?.id;
  if (!orgId) return <EmptyState title={t("dashboard.noTeam")} />;
  const templates = await getTemplates(orgId);
  const canCreate = ctx.teamSeasons.some((ts) => ts.canCoach);

  return (
    <>
      <PageHeader
        title={t("planner.templates")}
        description={t("planner.copyNote")}
        actions={
          canCreate ? (
            <ButtonLink href="/training/plans/new">
              <Plus aria-hidden /> {t("planner.newTemplate")}
            </ButtonLink>
          ) : null
        }
      />
      <TrainingTabs />
      {templates.length === 0 ? (
        <EmptyState title={t("planner.noTemplates")} />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {templates.map((tp) => (
            <li key={tp.id} className="border-border hover:border-primary rounded-md border p-3">
              <Link href={`/training/plans/${tp.id}`} className="font-medium hover:underline">
                {tp.name}
              </Link>
              {tp.description ? <p className="text-muted-foreground mt-1 line-clamp-2 text-sm">{tp.description}</p> : null}
              <div className="mt-2 flex flex-wrap gap-1">
                <Badge>{t("planner.blocksCount", { count: tp.blocks?.length ?? 0 })}</Badge>
                <Badge className="tabular">{t("planner.total", { minutes: totalMinutes(tp.blocks ?? []) })}</Badge>
                {tp.visibility === "private" ? <Badge tone="warning">{t("drills.private")}</Badge> : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
