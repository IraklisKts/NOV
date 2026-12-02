import { getTranslations } from "next-intl/server";
import { Card, CardTitle, EmptyState, PageHeader } from "@/components/ui/display";
import { getUserContext, isOrgAdmin } from "@/lib/auth/context";
import { getAnnouncements } from "@/features/announcements/server/queries";
import { AnnouncementList } from "@/features/announcements/components/announcement-list";
import { AnnouncementForm } from "@/features/announcements/components/announcement-form";

export async function generateMetadata() {
  return { title: (await getTranslations("announcements"))("title") };
}

export default async function AnnouncementsPage() {
  const [t, ctx] = await Promise.all([getTranslations(), getUserContext()]);
  const orgId = ctx.activeTeamSeason?.organizationId ?? ctx.organizations[0]?.id;
  if (!orgId) return <EmptyState title={t("dashboard.noTeam")} />;

  const admin = isOrgAdmin(ctx, orgId);
  const postable = ctx.teamSeasons
    .filter((ts) => ts.organizationId === orgId && ts.canManage && ts.seasonStatus !== "archived")
    .map((ts) => ({ id: ts.id, label: `${ts.teamName} · ${ts.seasonName}` }));
  const items = await getAnnouncements(orgId);

  return (
    <>
      <PageHeader title={t("announcements.title")} description={t("announcements.staffOnly")} />
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <AnnouncementList items={items} userId={ctx.userId} isAdmin={admin} />
        {admin || postable.length > 0 ? (
          <Card className="self-start">
            <CardTitle>{t("announcements.new")}</CardTitle>
            <AnnouncementForm teamSeasons={postable} canPostClubWide={admin} />
          </Card>
        ) : null}
      </div>
    </>
  );
}
