import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { LoginForm } from "@/features/auth/components/login-form";

export async function generateMetadata() {
  const t = await getTranslations("auth");
  return { title: t("title") };
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  const t = await getTranslations();
  return (
    <main className="bg-surface flex min-h-dvh items-center justify-center px-4">
      <div className="border-border bg-background w-full max-w-sm rounded-lg border p-6 shadow-sm">
        <div className="mb-3 flex items-center gap-3">
          <Image src="/brand/nov-logo.png" alt={t("app.logoAlt")} width={56} height={56} priority />
          <p className="text-primary text-sm font-medium">{t("app.name")}</p>
        </div>
        <h1 className="mt-1 text-2xl font-semibold">{t("auth.title")}</h1>
        <p className="text-muted-foreground mt-1 mb-6 text-sm">{t("auth.subtitle")}</p>
        <LoginForm next={next} linkError={error === "link"} />
      </div>
    </main>
  );
}
