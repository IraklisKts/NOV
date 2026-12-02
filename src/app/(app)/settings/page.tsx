import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardTitle, PageHeader } from "@/components/ui/display";
import { getUserContext } from "@/lib/auth/context";
import { setLocale } from "@/features/shell/actions";
import { PasswordForm } from "@/features/auth/components/password-form";

export default async function SettingsPage() {
  const [t, ctx] = await Promise.all([getTranslations(), getUserContext()]);
  return (
    <>
      <PageHeader title={t("settings.title")} description={ctx.fullName} />
      <div className="grid gap-6 lg:grid-cols-2">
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
      </div>
    </>
  );
}
