import { useTranslations } from "next-intl";
import { formatRep, repTarget, type SwimSet, type ZoneCode } from "../domain/swim-sets";
import { ZONE_COLORS } from "./display";

/** One suggested swimming set with target times per swim group. */
export function SwimSetView({
  title,
  set,
  minutes,
  distance,
  groups,
}: {
  title: string;
  set: SwimSet;
  minutes: number;
  distance: number;
  groups: { name: string; pace: number }[];
}) {
  const t = useTranslations("periodization.swim");
  const zone: ZoneCode = set.zone;
  return (
    <div className="border-border rounded-md border p-3">
      <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
        <span className="inline-block size-2.5 rounded-full" style={{ background: ZONE_COLORS[Number(zone[1]) - 1] }} />
        {title}
        <span className="text-muted-foreground text-xs font-normal">
          {zone} · {t("summary", { minutes, distance })}
        </span>
      </p>
      {set.rounds && set.rounds > 1 ? (
        <p className="text-muted-foreground mt-1 text-xs">{t("rounds", { rounds: set.rounds, rest: set.roundRest ?? 0 })}</p>
      ) : null}
      <ul className="mt-1.5 flex flex-col gap-1.5 text-sm">
        {set.parts.map((part, i) => {
          const targets = groups
            .map((g) => ({ name: g.name, s: repTarget(part, zone, g.pace) }))
            .filter((x): x is { name: string; s: number } => x.s != null);
          return (
            <li key={i}>
              <span className="tabular font-medium">
                {part.reps > 1 ? t("repsDist", { reps: part.reps, dist: part.dist }) : t("dist", { dist: part.dist })}
              </span>{" "}
              {t(`variant.${part.variant}`)}
              {part.rest ? <span className="text-muted-foreground"> · {t("rest", { rest: part.rest })}</span> : null}
              {zone === "Z5" ? <span className="text-muted-foreground"> · {t("max")}</span> : null}
              {targets.length ? (
                <span className="text-muted-foreground tabular block text-xs">
                  {t("targets")}: {targets.map((x) => `${x.name} ${formatRep(x.s)}`).join(" · ")}
                </span>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
