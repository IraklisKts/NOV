"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/training", key: "week" },
  { href: "/training/load", key: "load" },
  { href: "/training/attendance", key: "attendanceReport" },
  { href: "/training/calendar", key: "calendar" },
  { href: "/training/periodization", key: "periodization" },
  { href: "/training/plans", key: "templates" },
] as const;

/** Sub-navigation of the training section. */
export function TrainingTabs() {
  const t = useTranslations();
  const pathname = usePathname();
  return (
    <nav aria-label={t("training.title")} className="border-border mb-5 flex gap-1 overflow-x-auto overflow-y-hidden border-b">
      {TABS.map((tab) => {
        const active = tab.href === "/training" ? pathname === "/training" : pathname.startsWith(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-sm whitespace-nowrap",
              active
                ? "border-primary text-primary font-medium"
                : "text-muted-foreground hover:text-foreground border-transparent",
            )}
          >
            {tab.key === "templates" ? t("planner.templates") : t(`training.${tab.key}`)}
          </Link>
        );
      })}
    </nav>
  );
}
