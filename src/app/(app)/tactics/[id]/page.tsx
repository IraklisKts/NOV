import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/ui/display";
import { getUserContext, isOrgAdmin } from "@/lib/auth/context";
import { getFolders, getTactic } from "@/features/tactics/server/queries";
import { TacticEditorLoader } from "@/features/tactics/components/tactic-editor-loader";
import { emptyFrame, frameDataSchema } from "@/features/tactics/domain/frame";
import type { TacticMeta } from "@/features/tactics/schemas";

export async function generateMetadata() {
  return { title: (await getTranslations("tactics"))("title") };
}

export default async function TacticPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [t, ctx, tactic] = await Promise.all([getTranslations(), getUserContext(), getTactic(id)]);
  if (!tactic || tactic.archived_at) notFound();
  const folders = await getFolders(tactic.organization_id);
  const canEdit = tactic.owner_id === ctx.userId || isOrgAdmin(ctx, tactic.organization_id);

  // Parse stored frames defensively (schema_version 1); fall back to an empty frame.
  const frames = (tactic.frames ?? []).map((f) => {
    const data = frameDataSchema.safeParse(f.data);
    return { duration_ms: f.duration_ms, caption: f.caption, data: data.success ? data.data : emptyFrame().data };
  });
  const length = Number(tactic.pool_length_m) === 30 ? 30 : 25;

  return (
    <>
      <PageHeader title={t("tactics.title")} description={t(`tactics.situations.${tactic.situation as "other"}`)} />
      <TacticEditorLoader
        tacticId={tactic.id}
        canEdit={canEdit}
        folders={folders}
        initialFrames={frames.length ? frames : [emptyFrame()]}
        initialMeta={
          {
            name: tactic.name,
            description: tactic.description ?? "",
            situation: tactic.situation as TacticMeta["situation"],
            pool_length_m: length,
            pool_width_m: 20,
            visibility: tactic.visibility as TacticMeta["visibility"],
            folder_id: tactic.folder_id,
          } satisfies TacticMeta
        }
      />
    </>
  );
}
