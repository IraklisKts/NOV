"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { useTranslations } from "next-intl";
import { Languages, LogOut, Menu, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { setLocale, signOut } from "../actions";
import { ICONS, type NavItem } from "./nav-links";

const barItem = "flex w-full flex-col items-center gap-0.5 px-0.5 py-2 text-[11px] max-[359px]:text-[10px]";

/**
 * Phone and tablet navigation: a bottom bar with the daily sections and a
 * "More" sheet with every other section, the language and signing out.
 */
export function MobileNav({
  items,
  more,
  userName,
  otherLocale,
}: {
  items: NavItem[];
  more: NavItem[];
  userName: string;
  otherLocale: "el" | "en";
}) {
  const t = useTranslations();
  const pathname = usePathname();
  const sheet = useRef<HTMLDialogElement>(null);
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  const moreActive = more.some((i) => isActive(i.href));
  const close = () => sheet.current?.close();

  return (
    <>
      <nav
        aria-label={t("nav.menu")}
        className="border-border bg-background fixed inset-x-0 bottom-0 z-30 border-t pb-[env(safe-area-inset-bottom)] lg:hidden print:hidden"
      >
        <ul className="grid grid-cols-5">
          {items.map((item) => {
            const Icon = ICONS[item.icon];
            const active = isActive(item.href);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  aria-label={item.shortLabel ? item.label : undefined}
                  className={cn(barItem, active ? "text-primary font-medium" : "text-muted-foreground")}
                >
                  <Icon className="size-5 shrink-0" aria-hidden />
                  <span>{item.shortLabel ?? item.label}</span>
                </Link>
              </li>
            );
          })}
          <li>
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => sheet.current?.showModal()}
              className={cn(barItem, moreActive ? "text-primary font-medium" : "text-muted-foreground")}
            >
              <Menu className="size-5 shrink-0" aria-hidden />
              <span>{t("nav.more")}</span>
            </button>
          </li>
        </ul>
      </nav>

      <dialog
        ref={sheet}
        aria-label={t("nav.more")}
        // A tap outside the sheet lands on the dialog element itself
        onClick={(e) => e.target === e.currentTarget && close()}
        className="bg-background text-foreground fixed inset-x-0 top-auto bottom-0 m-0 w-full max-w-none rounded-t-2xl p-0 backdrop:bg-black/50 lg:hidden"
      >
        <div className="flex flex-col gap-4 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <div className="flex items-center justify-between gap-3">
            <p className="min-w-0 truncate font-medium">{userName}</p>
            <button
              type="button"
              onClick={close}
              aria-label={t("common.close")}
              className="hover:bg-surface flex size-11 shrink-0 items-center justify-center rounded-md"
            >
              <X className="size-5" aria-hidden />
            </button>
          </div>
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {more.map((item) => {
              const Icon = ICONS[item.icon];
              const active = isActive(item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={close}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "border-border flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-md border px-1 py-3 text-center text-xs",
                      active ? "border-primary text-primary font-medium" : "bg-surface",
                    )}
                  >
                    <Icon className="size-6 shrink-0" aria-hidden />
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
          <div className="border-border grid grid-cols-2 gap-2 border-t pt-4">
            <form action={setLocale} onSubmit={close}>
              <input type="hidden" name="locale" value={otherLocale} />
              <button className="hover:bg-surface flex h-11 w-full items-center justify-center gap-2 rounded-md text-sm">
                <Languages className="size-4" aria-hidden /> {otherLocale === "en" ? "English" : "Ελληνικά"}
              </button>
            </form>
            <form action={signOut}>
              <button className="hover:bg-surface flex h-11 w-full items-center justify-center gap-2 rounded-md text-sm">
                <LogOut className="size-4" aria-hidden /> {t("nav.signOut")}
              </button>
            </form>
          </div>
        </div>
      </dialog>
    </>
  );
}
