import { getFormatter, getTranslations } from "next-intl/server";
import { ZONE_COLORS } from "@/features/periodization/components/display";
import { ZONE_KEYS, type SwimZone, type ZoneKey } from "../domain/swum";

/** Metres and share per zone: the chart's numbers as text, one row per zone that was swum. */
export async function ZoneShare({
  byZone,
  zoneNames,
}: {
  byZone: Record<ZoneKey, number>;
  zoneNames: Partial<Record<SwimZone, string>>;
}) {
  const [t, format] = await Promise.all([getTranslations("swim"), getFormatter()]);
  const total = ZONE_KEYS.reduce((a, z) => a + byZone[z], 0);
  if (!total) return <p className="text-muted-foreground text-sm">{t("noMetres")}</p>;
  if (byZone.none === total) return <p className="text-muted-foreground text-sm">{t("zonesHint")}</p>;
  return (
    <ul className="flex flex-col gap-3.5 text-sm">
      {ZONE_KEYS.filter((z) => byZone[z] > 0).map((z) => (
        <li key={z}>
          <p className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 truncate">{z === "none" ? t("noZone") : zoneNames[z] ? `${z} · ${zoneNames[z]}` : z}</span>
            <span className="tabular shrink-0 font-semibold">{format.number(byZone[z] / total, { style: "percent" })}</span>
          </p>
          <div className="bg-surface mt-1 h-2 overflow-hidden rounded-r">
            <div
              className="h-full rounded-r"
              style={{
                width: `${(byZone[z] / total) * 100}%`,
                background: z === "none" ? "var(--zone-none)" : ZONE_COLORS[Number(z[1]) - 1],
              }}
            />
          </div>
          <p className="text-muted-foreground mt-0.5 text-xs">{t("metres", { value: format.number(byZone[z]) })}</p>
        </li>
      ))}
    </ul>
  );
}
