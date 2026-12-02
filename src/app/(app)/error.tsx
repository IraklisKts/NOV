"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations("errors");
  useEffect(() => {
    // Hook for error tracking (e.g. Sentry) — never log personal data.
    console.error(error.digest ?? error.message);
  }, [error]);
  return (
    <div className="flex flex-col items-start gap-3 py-10">
      <h1 className="text-xl font-semibold">{t("pageTitle")}</h1>
      <p className="text-muted-foreground text-sm">{t("unexpected")}</p>
      <Button onClick={reset}>{t("retry")}</Button>
    </div>
  );
}
