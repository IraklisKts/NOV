import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Alert, PageHeader } from "@/components/ui/display";
import { getUserContext, isOrgAdmin } from "@/lib/auth/context";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const [t, ctx] = await Promise.all([getTranslations(), getUserContext()]);
  if (!isOrgAdmin(ctx)) return <Alert tone="warning">{t("admin.noAccess")}</Alert>;

  const tabs = [
    { href: "/admin", label: t("admin.teams") },
    { href: "/admin/people", label: t("admin.members") },
    { href: "/admin/competitions", label: t("admin.competitions") },
    { href: "/admin/audit", label: t("admin.audit") },
  ];
  return (
    <>
      <PageHeader title={t("admin.title")} description={ctx.organizations.find((o) => o.isAdmin)?.name} />
      <nav className="border-border mb-6 flex flex-wrap gap-2 border-b pb-3">
        {tabs.map((tab) => (
          <Link key={tab.href} href={tab.href} className="hover:bg-surface rounded-md px-3 py-1.5 text-sm">
            {tab.label}
          </Link>
        ))}
      </nav>
      {children}
    </>
  );
}
