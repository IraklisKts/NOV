import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import type { TargetLevel } from "../domain/values";

/** Cell tint by level against the club standard. */
export const LEVEL_TINT: Record<TargetLevel, string> = {
  target: "bg-success/15",
  basic: "bg-warning/15",
  below: "bg-danger/10",
};

const LEVELS = [
  ["target", "bg-success/15 border-success/40"],
  ["basic", "bg-warning/15 border-warning/40"],
  ["below", "bg-danger/10 border-danger/40"],
] as const;

/** Colour key for results tinted against the club standard. */
export function LevelLegend({ className }: { className?: string }) {
  const t = useTranslations("ergo.level");
  return (
    <ul className={cn("text-muted-foreground flex flex-wrap gap-3 text-xs", className)} aria-label={t("legend")}>
      {LEVELS.map(([k, cls]) => (
        <li key={k} className="flex items-center gap-1.5">
          <span className={cn("inline-block size-3 rounded-sm border", cls)} aria-hidden />
          {t(k)}
        </li>
      ))}
    </ul>
  );
}
