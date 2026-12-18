"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { selectTeamSeason } from "../actions";

type Option = { id: string; label: string };

export function TeamSeasonSwitcher({
  options,
  activeId,
  compact = false,
}: {
  options: Option[];
  activeId: string | null;
  /** mobile top bar: no visible label, fills the available width */
  compact?: boolean;
}) {
  const t = useTranslations("nav");
  const [pending, startTransition] = useTransition();

  if (options.length === 0) {
    return <p className="text-xs text-white/70">{t("noTeamSeason")}</p>;
  }

  return (
    <label className={compact ? "block min-w-0 text-xs text-white/70" : "flex flex-col gap-1 text-xs text-white/70"}>
      <span className={compact ? "sr-only" : undefined}>{t("teamSeason")}</span>
      <select
        className="h-10 w-full min-w-0 truncate rounded-md border border-white/20 bg-white/10 px-2 text-sm text-white [color-scheme:dark] disabled:opacity-60 [&>option]:bg-[#170e3b] [&>option]:text-white"
        value={activeId ?? undefined}
        disabled={pending || options.length < 2}
        onChange={(e) => {
          const fd = new FormData();
          fd.set("teamSeasonId", e.target.value);
          startTransition(() => selectTeamSeason(fd));
        }}
      >
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
