import Link from "next/link";
import { redirect } from "next/navigation";
import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { LogOut } from "lucide-react";
import { getUserContext, isOrgAdmin } from "@/lib/auth/context";
import { NavLinks, type NavItem } from "@/features/shell/components/nav-links";
import { isAssistantEnabled } from "@/features/assistant/server/queries";
import { TeamSeasonSwitcher } from "@/features/shell/components/team-season-switcher";
import { setLocale, signOut } from "@/features/shell/actions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await getUserContext();
  // Admins must complete two-factor verification before using the app (ADR 0009).
  if (ctx.mfaRequired) redirect("/auth/mfa");
  const [t, aiEnabled] = await Promise.all([getTranslations(), isAssistantEnabled()]);
  const isProduction = process.env.NEXT_PUBLIC_APP_ENV === "production";
  /** Local install with the club's real rosters (git-ignored seed file); see docs/development.md. */
  const realDataLocal = process.env.NOV_LOCAL_REAL_DATA === "true";

  const items: NavItem[] = [
    { href: "/dashboard", label: t("nav.dashboard"), shortLabel: t("nav.dashboardShort"), icon: "dashboard" },
    { href: "/training", label: t("nav.training"), icon: "training" },
    { href: "/matches", label: t("nav.matches"), icon: "matches" },
    { href: "/athletes", label: t("nav.athletes"), icon: "athletes" },
    { href: "/drills", label: t("nav.drills"), icon: "drills" },
    { href: "/tactics", label: t("nav.tactics"), icon: "tactics" },
    { href: "/ergometrics", label: t("nav.ergometrics"), icon: "ergometrics" },
    { href: "/analytics", label: t("nav.analytics"), icon: "analytics" },
    ...(aiEnabled ? [{ href: "/assistant", label: t("nav.assistant"), icon: "assistant" as const }] : []),
    { href: "/announcements", label: t("nav.announcements"), icon: "announcements" },
  ];
  if (isOrgAdmin(ctx)) items.push({ href: "/admin", label: t("nav.admin"), icon: "admin" });
  items.push({ href: "/settings", label: t("nav.settings"), icon: "settings" });

  const options = ctx.teamSeasons.map((ts) => ({ id: ts.id, label: `${ts.teamName} · ${ts.seasonName}` }));
  const otherLocale = ctx.locale === "el" ? "en" : "el";

  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <aside className="bg-primary-deep hidden w-64 shrink-0 flex-col gap-6 p-4 text-white lg:flex print:hidden">
        <div className="flex items-center gap-3">
          <Image
            src="/brand/nov-logo.png"
            alt={t("app.logoAlt")}
            width={44}
            height={44}
            priority
            className="shrink-0 rounded-full bg-white p-0.5"
          />
          <div className="min-w-0">
            <p className="text-base leading-tight font-semibold">{t("app.name")}</p>
            <p className="mt-0.5 text-[11px] leading-snug text-white/60">{t("app.tagline")}</p>
          </div>
        </div>
        <TeamSeasonSwitcher options={options} activeId={ctx.activeTeamSeason?.id ?? null} />
        <nav aria-label={t("nav.menu")} className="flex-1">
          <NavLinks items={items} />
        </nav>
        <div className="flex flex-col gap-2 border-t border-white/10 pt-4 text-sm">
          <p className="truncate text-white/80" title={ctx.fullName}>
            {ctx.fullName}
          </p>
          <div className="flex items-center justify-between">
            <form action={setLocale}>
              <input type="hidden" name="locale" value={otherLocale} />
              <button className="rounded px-2 py-1 text-xs text-white/80 hover:bg-white/10" aria-label={t("nav.language")}>
                {otherLocale === "en" ? "EN" : "ΕΛ"}
              </button>
            </form>
            <form action={signOut}>
              <button className="flex items-center gap-1 rounded px-2 py-1 text-xs text-white/80 hover:bg-white/10">
                <LogOut className="size-4" aria-hidden /> {t("nav.signOut")}
              </button>
            </form>
          </div>
        </div>
      </aside>

      {/* Mobile / tablet top bar */}
      <header className="bg-primary-deep sticky top-0 z-30 flex h-14 items-center gap-3 px-4 text-white lg:hidden print:hidden">
        <Link href="/dashboard" className="flex shrink-0 items-center gap-2 font-semibold whitespace-nowrap">
          <Image
            src="/brand/nov-logo.png"
            alt={t("app.logoAlt")}
            width={34}
            height={34}
            className="rounded-full bg-white p-0.5"
          />
          <span className="sm:hidden">{t("app.shortName")}</span>
          <span className="hidden sm:inline">{t("app.name")}</span>
        </Link>
        <div className="ml-auto min-w-0 flex-1 sm:max-w-72">
          <TeamSeasonSwitcher options={options} activeId={ctx.activeTeamSeason?.id ?? null} compact />
        </div>
      </header>

      <div className="flex min-w-0 flex-1 flex-col">
        {!isProduction ? (
          <div className="bg-warning/15 text-warning px-4 py-1 text-center text-xs print:hidden">
            {t(realDataLocal ? "app.realDataBanner" : "app.syntheticBanner")}
          </div>
        ) : null}
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-24 sm:px-6 lg:pb-6 print:max-w-none print:p-0">
          {children}
        </main>
      </div>

      {/* Mobile bottom navigation */}
      <nav
        aria-label={t("nav.menu")}
        className="border-border bg-background fixed inset-x-0 bottom-0 border-t lg:hidden print:hidden"
      >
        <NavLinks
          items={items.filter(
            (i) =>
              i.icon !== "admin" &&
              i.icon !== "announcements" &&
              i.icon !== "drills" &&
              i.icon !== "tactics" &&
              i.icon !== "analytics" &&
              i.icon !== "ergometrics" &&
              i.icon !== "assistant",
          )}
          orientation="horizontal"
        />
      </nav>
    </div>
  );
}
