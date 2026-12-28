"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/training", key: "week" },
  { href: "/training/load", key: "load" },
  { href: "/training/swim", key: "swim" },
  { href: "/training/attendance", key: "attendanceReport" },
  { href: "/training/calendar", key: "calendar" },
  { href: "/training/periodization", key: "periodization" },
  { href: "/training/plans", key: "templates" },
] as const;

/**
 * Sub-navigation of the training section. On narrow screens it scrolls sideways:
 * the active tab is scrolled into view and the edges fade where more tabs hide.
 */
export function TrainingTabs() {
  const t = useTranslations();
  const pathname = usePathname();
  const navRef = useRef<HTMLElement>(null);
  const [hidden, setHidden] = useState({ left: false, right: false });

  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    nav.querySelector<HTMLElement>("[aria-current=page]")?.scrollIntoView({ block: "nearest", inline: "center" });
    const update = () =>
      setHidden({
        left: nav.scrollLeft > 4,
        right: nav.scrollLeft + nav.clientWidth < nav.scrollWidth - 4,
      });
    update();
    nav.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      nav.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [pathname]);

  const fade =
    hidden.left && hidden.right
      ? "[mask-image:linear-gradient(to_right,transparent,black_2rem,black_calc(100%-2rem),transparent)]"
      : hidden.right
        ? "[mask-image:linear-gradient(to_right,black_calc(100%-2rem),transparent)]"
        : hidden.left
          ? "[mask-image:linear-gradient(to_right,transparent,black_2rem)]"
          : "";

  return (
    <nav
      ref={navRef}
      aria-label={t("training.title")}
      className={cn("border-border mb-5 flex [scrollbar-width:none] gap-1 overflow-x-auto overflow-y-hidden border-b", fade)}
    >
      {TABS.map((tab) => {
        const active = tab.href === "/training" ? pathname === "/training" : pathname.startsWith(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-sm whitespace-nowrap max-lg:py-3",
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
