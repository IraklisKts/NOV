"use client";

import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { ChevronDown } from "lucide-react";

/** Optional form fields kept closed until needed; opens by itself when one of them has an error. */
export function MoreFields({
  summary,
  defaultOpen = false,
  forceOpen = false,
  children,
}: {
  /** what is inside, so nobody has to open it to find out */
  summary: string;
  defaultOpen?: boolean;
  forceOpen?: boolean;
  children: ReactNode;
}) {
  const t = useTranslations("common");
  const [open, setOpen] = useState(defaultOpen);
  return (
    <details
      open={open || forceOpen}
      onToggle={(e) => setOpen(e.currentTarget.open)}
      className="group border-border rounded-md border"
    >
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-3 py-2 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <span className="block text-sm font-medium">{t("moreDetails")}</span>
          <span className="text-muted-foreground block text-xs">{summary}</span>
        </span>
        <ChevronDown className="size-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="flex flex-col gap-4 p-3 pt-1">{children}</div>
    </details>
  );
}
