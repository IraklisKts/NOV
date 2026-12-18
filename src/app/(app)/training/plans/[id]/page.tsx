import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/ui/display";
import { getUserContext, isOrgAdmin } from "@/lib/auth/context";
import { getDrillOptions, getTemplate } from "@/features/training/planner/queries";
import { TemplateEditor } from "@/features/training/planner/template-editor";

export async function generateMetadata() {
  return { title: (await getTranslations())("planner.templates") };
}

export default async function TemplatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [t, ctx, tp] = await Promise.all([getTranslations(), getUserContext(), getTemplate(id)]);
  if (!tp) notFound();
  const drills = await getDrillOptions(tp.organization_id);
  const canEdit = tp.owner_id === ctx.userId || isOrgAdmin(ctx, tp.organization_id);
  return (
    <>
      <PageHeader title={canEdit ? t("planner.editTemplate") : tp.name} />
      <TemplateEditor
        templateId={tp.id}
        canEdit={canEdit}
        drills={drills}
        initial={{
          name: tp.name,
          description: tp.description ?? "",
          visibility: tp.visibility as "private" | "organization",
          blocks: (tp.blocks ?? []).map((b) => ({ title: b.title, minutes: b.minutes, drill_id: b.drill_id, notes: b.notes })),
        }}
      />
    </>
  );
}
