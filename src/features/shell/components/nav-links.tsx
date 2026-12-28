"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BarChart3,
  CalendarDays,
  Dumbbell,
  Shapes,
  LayoutDashboard,
  Megaphone,
  Settings,
  Shield,
  Trophy,
  Users,
  UsersRound,
  FlaskConical,
} from "lucide-react";
import { cn } from "@/lib/utils";

export const ICONS = {
  dashboard: LayoutDashboard,
  training: CalendarDays,
  matches: Trophy,
  athletes: Users,
  team: UsersRound,
  announcements: Megaphone,
  drills: Dumbbell,
  tactics: Shapes,
  analytics: BarChart3,
  assistant: FlaskConical,
  ergometrics: Activity,
  admin: Shield,
  settings: Settings,
} as const;

export type NavItem = {
  href: string;
  label: string;
  icon: keyof typeof ICONS;
  /** shorter label for the mobile bar */ shortLabel?: string;
};

/** Desktop sidebar; phones and tablets use MobileNav. */
export function NavLinks({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  return (
    <ul className="flex flex-col gap-1">
      {items.map((item) => {
        const Icon = ICONS[item.icon];
        const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex h-10 items-center gap-3 rounded-md px-3 text-sm text-white/80 hover:bg-white/10 hover:text-white",
                active && "bg-white/15 text-white",
              )}
            >
              <Icon className="size-5 shrink-0" aria-hidden />
              <span>{item.label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
