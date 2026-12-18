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

const ICONS = {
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

export function NavLinks({ items, orientation = "vertical" }: { items: NavItem[]; orientation?: "vertical" | "horizontal" }) {
  const pathname = usePathname();
  return (
    <ul className={cn(orientation === "vertical" ? "flex flex-col gap-1" : "flex justify-around")}>
      {items.map((item) => {
        const Icon = ICONS[item.icon];
        const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              aria-label={orientation === "horizontal" && item.shortLabel ? item.label : undefined}
              className={cn(
                orientation === "vertical"
                  ? "flex h-10 items-center gap-3 rounded-md px-3 text-sm text-white/80 hover:bg-white/10 hover:text-white"
                  : "text-muted-foreground flex min-w-16 flex-col items-center gap-0.5 px-2 py-2 text-[11px]",
                active && (orientation === "vertical" ? "bg-white/15 text-white" : "text-primary font-medium"),
              )}
            >
              <Icon className="size-5 shrink-0" aria-hidden />
              <span>{orientation === "horizontal" ? (item.shortLabel ?? item.label) : item.label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
