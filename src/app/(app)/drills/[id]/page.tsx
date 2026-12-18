import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Pencil } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Badge, Card, CardTitle, PageHeader } from "@/components/ui/display";
import { getUserContext, isOrgAdmin } from "@/lib/auth/context";
import { getDrill, getDrillCategories } from "@/features/drills/server/queries";
import { ArchiveDrillButton } from "@/features/drills/components/drill-buttons";

export async function generateMetadata() {
  return { title: (await getTranslations())("drills.title") };
}

export default async function DrillPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [t, ctx, drill] = await Promise.all([getTranslations(), getUserContext(), getDrill(id)]);
  if (!drill) notFound();
  const categories = await getDrillCategories(drill.organization_id);
  const catName = new Map(categories.map((c) => [c.id, ctx.locale === "en" ? c.name_en : c.name_el]));
  const canEdit = drill.owner_id === ctx.userId || isOrgAdmin(ctx, drill.organization_id);

  return (
    <>
      <PageHeader
        title={drill.name}
        description={t("drills.by", { name: drill.owner?.full_name ?? "" })}
        actions={
          canEdit && !drill.archived_at ? (
            <>
              <ButtonLink href={`/drills/${drill.id}/edit`} variant="secondary" size="sm">
                <Pencil aria-hidden /> {t("common.edit")}
              </ButtonLink>
              <ArchiveDrillButton drillId={drill.id} />
            </>
          ) : drill.archived_at ? (
            <Badge>{t("drills.archived")}</Badge>
          ) : null
        }
      />
      <div className="mb-6 flex flex-wrap gap-1">
        {(drill.links ?? []).map((l) => (
          <Badge key={l.category_id} tone="primary">
            {catName.get(l.category_id)}
          </Badge>
        ))}
        <Badge>
          {t("drills.difficulty")}: {"★".repeat(drill.difficulty)}
        </Badge>
        {drill.duration_minutes ? <Badge>{t("drills.minutes", { count: drill.duration_minutes })}</Badge> : null}
        {drill.min_athletes || drill.max_athletes ? (
          <Badge>
            {t("drills.athletes")}: {drill.min_athletes ?? "…"}–{drill.max_athletes ?? "…"}
          </Badge>
        ) : null}
        {drill.visibility === "private" ? <Badge tone="warning">{t("drills.private")}</Badge> : null}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        {drill.objective ? (
          <Card>
            <CardTitle>{t("drills.objective")}</CardTitle>
            <p className="text-sm whitespace-pre-line">{drill.objective}</p>
          </Card>
        ) : null}
        {drill.description ? (
          <Card>
            <CardTitle>{t("drills.description")}</CardTitle>
            <p className="text-sm whitespace-pre-line">{drill.description}</p>
          </Card>
        ) : null}
        {drill.instructions.length > 0 ? (
          <Card>
            <CardTitle>{t("drills.instructions")}</CardTitle>
            <ol className="list-decimal space-y-1 pl-5 text-sm">
              {drill.instructions.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ol>
          </Card>
        ) : null}
        {drill.equipment.length > 0 || drill.video_urls.length > 0 ? (
          <Card>
            {drill.equipment.length > 0 ? (
              <>
                <CardTitle>{t("drills.equipment")}</CardTitle>
                <p className="mb-4 text-sm">{drill.equipment.join(", ")}</p>
              </>
            ) : null}
            {drill.video_urls.length > 0 ? (
              <>
                <CardTitle>{t("drills.videos")}</CardTitle>
                <ul className="space-y-1 text-sm">
                  {drill.video_urls.map((u) => (
                    <li key={u}>
                      <a
                        href={u}
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        className="text-primary break-all hover:underline"
                      >
                        {u}
                      </a>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </Card>
        ) : null}
        {drill.coaching_notes ? (
          <Card>
            <CardTitle>{t("drills.coachingNotes")}</CardTitle>
            <p className="text-sm whitespace-pre-line">{drill.coaching_notes}</p>
          </Card>
        ) : null}
      </div>
    </>
  );
}
