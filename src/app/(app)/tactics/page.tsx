import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { Plus } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Badge, EmptyState, PageHeader } from "@/components/ui/display";
import { Select } from "@/components/ui/form-controls";
import { getUserContext } from "@/lib/auth/context";
import { getFolders, getTactics } from "@/features/tactics/server/queries";
import { TacticPreview } from "@/features/tactics/components/tactic-preview";
import { frameDataSchema } from "@/features/tactics/domain/frame";

export async function generateMetadata() {
  return { title: (await getTranslations("tactics"))("title") };
}

export default async function TacticsPage({ searchParams }: { searchParams: Promise<{ folder?: string }> }) {
  const [t, format, ctx, sp] = await Promise.all([getTranslations(), getFormatter(), getUserContext(), searchParams]);
  const orgId = ctx.activeTeamSeason?.organizationId ?? ctx.organizations[0]?.id;
  if (!orgId) return <EmptyState title={t("dashboard.noTeam")} />;
  const folder = sp.folder && /^[0-9a-f-]{36}$/i.test(sp.folder) ? sp.folder : undefined;
  const [folders, tactics] = await Promise.all([getFolders(orgId), getTactics(orgId, folder)]);
  const folderName = new Map(folders.map((f) => [f.id, f.name]));
  const canCreate = ctx.teamSeasons.some((ts) => ts.canCoach || ts.roles.includes("analyst"));

  return (
    <>
      <PageHeader
        title={t("tactics.title")}
        actions={
          canCreate ? (
            <ButtonLink href="/tactics/new">
              <Plus aria-hidden /> {t("tactics.new")}
            </ButtonLink>
          ) : null
        }
      />
      {folders.length > 0 ? (
        <form className="mb-4 flex gap-2">
          <Select name="folder" defaultValue={folder ?? ""} aria-label={t("tactics.folder")} className="max-w-64">
            <option value="">{t("tactics.allFolders")}</option>
            {folders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </Select>
          <Button type="submit" variant="secondary">
            {t("common.search")}
          </Button>
        </form>
      ) : null}
      {tactics.length === 0 ? (
        <EmptyState title={t("tactics.empty")} />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {tactics.map((tc) => (
            <li key={tc.id} className="border-border hover:border-primary flex flex-col gap-2 rounded-md border p-3">
              <Link href={`/tactics/${tc.id}`} aria-hidden tabIndex={-1}>
                <TacticPreview
                  label={tc.name}
                  length={Number(tc.pool_length_m) === 30 ? 30 : 25}
                  frames={[...(tc.frames ?? [])]
                    .sort((a, b) => a.position - b.position)
                    .map((f) => {
                      const d = frameDataSchema.safeParse(f.data);
                      return {
                        duration_ms: f.duration_ms,
                        data: d.success ? d.data : { tokens: [], arrows: [], texts: [], zones: [] },
                      };
                    })}
                />
              </Link>
              <Link href={`/tactics/${tc.id}`} className="font-medium hover:underline">
                {tc.name}
              </Link>
              <div className="flex flex-wrap gap-1">
                <Badge tone="primary">{t(`tactics.situations.${tc.situation as "other"}`)}</Badge>
                <Badge>{t("tactics.frames", { count: tc.frames?.length ?? 0 })}</Badge>
                {tc.folder_id ? <Badge>{folderName.get(tc.folder_id)}</Badge> : null}
                {tc.visibility === "private" ? <Badge tone="warning">{t("drills.private")}</Badge> : null}
              </div>
              <span className="text-muted-foreground text-xs">{format.dateTime(new Date(tc.updated_at), "dateTime")}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
