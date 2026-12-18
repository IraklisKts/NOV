import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Alert, PageHeader } from "@/components/ui/display";
import { getUserContext, isOrgAdmin } from "@/lib/auth/context";
import { getDrill, getDrillCategories } from "@/features/drills/server/queries";
import { DrillForm } from "@/features/drills/components/drill-form";

export async function generateMetadata() {
  return { title: (await getTranslations())("drills.edit") };
}

export default async function EditDrillPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [t, ctx, drill] = await Promise.all([getTranslations(), getUserContext(), getDrill(id)]);
  if (!drill) notFound();
  if (drill.owner_id !== ctx.userId && !isOrgAdmin(ctx, drill.organization_id))
    return <Alert tone="warning">{t("errors.forbidden")}</Alert>;
  const categories = await getDrillCategories(drill.organization_id);
  return (
    <>
      <PageHeader title={t("drills.edit")} description={drill.name} />
      <DrillForm
        categories={categories}
        drillId={drill.id}
        defaultValues={{
          name: drill.name,
          description: drill.description ?? "",
          objective: drill.objective ?? "",
          difficulty: drill.difficulty,
          duration_minutes: drill.duration_minutes,
          min_athletes: drill.min_athletes,
          max_athletes: drill.max_athletes,
          equipment: drill.equipment.join(", "),
          instructions: drill.instructions.join("\n"),
          video_urls: drill.video_urls.join("\n"),
          coaching_notes: drill.coaching_notes ?? "",
          visibility: drill.visibility as "private" | "organization",
          category_ids: (drill.links ?? []).map((l) => l.category_id),
        }}
      />
    </>
  );
}
