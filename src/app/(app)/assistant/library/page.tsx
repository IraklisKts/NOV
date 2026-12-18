import { getTranslations } from "next-intl/server";
import { Alert, PageHeader } from "@/components/ui/display";
import { ButtonLink } from "@/components/ui/button";
import { getUserContext } from "@/lib/auth/context";
import { Library } from "@/features/assistant/components/library";
import { getLibrary, isAssistantEnabled } from "@/features/assistant/server/queries";

export async function generateMetadata() {
  return { title: (await getTranslations("assistant.library"))("title") };
}

export default async function AssistantLibraryPage() {
  const [t, ctx, enabled] = await Promise.all([getTranslations("assistant"), getUserContext(), isAssistantEnabled()]);
  const organizationId = ctx.activeTeamSeason?.organizationId ?? ctx.organizations[0]?.id;
  if (!enabled || !organizationId) {
    return (
      <>
        <PageHeader title={t("library.title")} />
        <Alert tone="info" title={t("disabledTitle")}>
          {t("disabled")}
        </Alert>
      </>
    );
  }
  const { sources, notes } = await getLibrary(organizationId);
  return (
    <>
      <PageHeader
        title={t("library.title")}
        description={t("library.subtitle")}
        actions={
          <ButtonLink href="/assistant" variant="secondary" size="sm">
            {t("backToAssistant")}
          </ButtonLink>
        }
      />
      <Library sources={sources} notes={notes} userId={ctx.userId} />
    </>
  );
}
