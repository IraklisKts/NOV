import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { PasswordForm } from "@/features/auth/components/password-form";

export default async function SetPasswordPage() {
  const t = await getTranslations();
  return (
    <main className="bg-surface flex min-h-dvh items-center justify-center px-4">
      <div className="border-border bg-background w-full max-w-sm rounded-lg border p-6 shadow-sm">
        <div className="mb-3 flex items-center gap-3">
          <Image src="/brand/nov-logo.png" alt={t("app.logoAlt")} width={56} height={56} priority />
          <p className="text-primary text-sm font-medium">{t("app.name")}</p>
        </div>
        <h1 className="mt-1 mb-6 text-2xl font-semibold">{t("auth.setPasswordTitle")}</h1>
        <PasswordForm continueHref="/dashboard" />
      </div>
    </main>
  );
}
