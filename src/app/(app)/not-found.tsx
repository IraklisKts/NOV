import { getTranslations } from "next-intl/server";
import { ButtonLink } from "@/components/ui/button";

export default async function NotFound() {
  const t = await getTranslations();
  return (
    <div className="flex flex-col items-start gap-3 py-10">
      <h1 className="text-xl font-semibold">{t("errors.notFoundTitle")}</h1>
      <p className="text-muted-foreground text-sm">{t("errors.notFoundBody")}</p>
      <ButtonLink href="/dashboard" variant="secondary">
        {t("nav.dashboard")}
      </ButtonLink>
    </div>
  );
}
