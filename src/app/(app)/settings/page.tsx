import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardTitle, PageHeader } from "@/components/ui/display";
import { setLocale } from "@/features/shell/actions";
import { PasswordForm } from "@/features/auth/components/password-form";
import { ProfileNameForm } from "@/features/shell/components/profile-name-form";
import { NoticeDaysForm } from "@/features/competitions/components/notice-days-form";
import { noticeDaysOf } from "@/features/competitions/domain/phases";
import { getUserContext, isOrgAdmin } from "@/lib/auth/context";
import { getCalendarFeed } from "@/features/calendar/server/queries";
import { CalendarFeedCard } from "@/features/calendar/components/calendar-feed-card";

export async function generateMetadata() {
  return { title: (await getTranslations())("settings.title") };
}

export default async function SettingsPage() {
  const [t, ctx, feed] = await Promise.all([getTranslations(), getUserContext(), getCalendarFeed()]);
  const orgId = ctx.activeTeamSeason?.organizationId ?? ctx.organizations[0]?.id;
  return (
    <>
      <PageHeader title={t("settings.title")} description={ctx.fullName} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardTitle>{t("settings.profile")}</CardTitle>
          <ProfileNameForm fullName={ctx.fullName} />
        </Card>
        <Card>
          <CardTitle>{t("competitions.settingsTitle")}</CardTitle>
          <NoticeDaysForm
            days={noticeDaysOf(ctx.organizations.find((o) => o.id === orgId)?.settings)}
            canEdit={Boolean(orgId) && isOrgAdmin(ctx, orgId)}
          />
        </Card>
        <Card>
          <CardTitle>{t("settings.language")}</CardTitle>
          <div className="flex gap-2">
            {(["el", "en"] as const).map((l) => (
              <form key={l} action={setLocale}>
                <input type="hidden" name="locale" value={l} />
                <Button variant={ctx.locale === l ? "default" : "secondary"} aria-pressed={ctx.locale === l}>
                  {l === "el" ? t("settings.greek") : t("settings.english")}
                </Button>
              </form>
            ))}
          </div>
        </Card>
        <Card>
          <CardTitle>{t("mfa.status")}</CardTitle>
          <Badge tone={ctx.mfaVerified ? "success" : "neutral"}>{ctx.mfaVerified ? t("mfa.enabled") : t("mfa.notEnabled")}</Badge>
        </Card>
        <Card>
          <CardTitle>{t("settings.changePassword")}</CardTitle>
          <PasswordForm />
        </Card>
        <Card>
          <CardTitle>{t("calendar.title")}</CardTitle>
          <CalendarFeedCard feed={feed} />
        </Card>
      </div>
    </>
  );
}
