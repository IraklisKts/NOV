import Image from "next/image";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { LogOut } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "@/features/shell/actions";
import { MfaEnroll, MfaVerify } from "@/features/auth/components/mfa-forms";

export async function generateMetadata() {
  return { title: (await getTranslations("mfa"))("title") };
}

/** Second factor for admins: enroll an authenticator app once, then enter a code at each sign-in. */
export default async function MfaPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next: nextParam } = await searchParams;
  const next = nextParam?.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/dashboard";
  const t = await getTranslations();
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) redirect("/login");

  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.currentLevel === "aal2") redirect(next);
  const { data: factors } = await supabase.auth.mfa.listFactors();
  const verified = factors?.totp?.find((f) => f.status === "verified");

  return (
    <main className="bg-surface flex min-h-dvh items-center justify-center px-4">
      <div className="border-border bg-background w-full max-w-sm rounded-lg border p-6 shadow-sm">
        <div className="mb-3 flex items-center gap-3">
          <Image src="/brand/nov-logo.png" alt={t("app.logoAlt")} width={56} height={56} priority />
          <p className="text-primary text-sm font-medium">{t("app.name")}</p>
        </div>
        <h1 className="mt-1 text-2xl font-semibold">{verified ? t("mfa.verifyTitle") : t("mfa.title")}</h1>
        <p className="text-muted-foreground mt-1 mb-6 text-sm">{verified ? t("mfa.verifyHelp") : t("mfa.help")}</p>
        {verified ? <MfaVerify factorId={verified.id} next={next} /> : <MfaEnroll next={next} />}
        <form action={signOut} className="mt-6 border-t pt-4">
          <button className="text-muted-foreground flex items-center gap-1 text-xs hover:underline">
            <LogOut className="size-3" aria-hidden /> {t("nav.signOut")}
          </button>
        </form>
      </div>
    </main>
  );
}
