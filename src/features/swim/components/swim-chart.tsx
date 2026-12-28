"use client";

import { useRef, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { ZONE_COLORS } from "@/features/periodization/components/display";
import { ZONE_KEYS, type SwimZone, type ZoneKey } from "../domain/swum";

export const zoneColor = (z: ZoneKey) => (z === "none" ? "var(--zone-none)" : ZONE_COLORS[Number(z[1]) - 1]!);

export type SwimBar = {
  key: string;
  /** under the bar: "Δευ" + "28", or "21–27" */
  label: string;
  sublabel?: string;
  /** tooltip and screen-reader title */
  title: string;
  metres: number;
  /** metres per zone already swum / still planned (planned ones are drawn faded, on top) */
  swum: Record<ZoneKey, number>;
  planned: Record<ZoneKey, number>;
  plannedMetres: number;
  sessions: number;
  load: number;
  /** today / this week */
  current: boolean;
};

const PLOT_HEIGHT = 200;

/** Stacked columns of swum metres by intensity zone; one scale from zero, value on each column. */
export function SwimChart({
  bars,
  zoneNames,
  label,
}: {
  bars: SwimBar[];
  zoneNames: Partial<Record<SwimZone, string>>;
  label: string;
}) {
  const t = useTranslations("swim");
  const format = useFormatter();
  const [active, setActive] = useState<number | null>(null);
  const touch = useRef(false);
  const max = Math.max(1, ...bars.map((b) => b.metres));
  const inZone = (b: SwimBar, z: ZoneKey) => b.swum[z] + b.planned[z];
  const present = ZONE_KEYS.filter((z) => bars.some((b) => inZone(b, z) > 0));
  const name = (z: ZoneKey) => (z === "none" ? t("noZone") : zoneNames[z] ? `${z} · ${zoneNames[z]}` : z);
  const metres = (n: number) => t("metres", { value: format.number(n) });
  const shown = active == null ? null : bars[active]!;

  return (
    <figure aria-label={label}>
      <div className="relative">
        <div className="flex" onPointerLeave={() => (touch.current ? undefined : setActive(null))}>
          {bars.map((b, i) => (
            <button
              key={b.key}
              type="button"
              className="group flex min-w-0 flex-1 cursor-default flex-col items-center rounded-md focus-visible:outline-2"
              aria-label={[
                b.title,
                metres(b.metres),
                ...present.filter((z) => inZone(b, z)).map((z) => `${name(z)} ${metres(inZone(b, z))}`),
              ].join(", ")}
              onPointerDown={(e) => (touch.current = e.pointerType !== "mouse")}
              onPointerEnter={(e) => (e.pointerType === "mouse" ? setActive(i) : undefined)}
              onClick={() => setActive((cur) => (touch.current && cur === i ? null : i))}
              onFocus={(e) => (e.currentTarget.matches(":focus-visible") ? setActive(i) : undefined)}
              onBlur={() => setActive(null)}
            >
              <span className="flex w-full flex-col items-center justify-end" style={{ height: PLOT_HEIGHT }}>
                <span className={cn("text-[11px] leading-4", b.metres ? "text-foreground font-medium" : "text-muted-foreground")}>
                  {b.metres ? format.number(b.metres) : ""}
                </span>
                <span
                  className={cn(
                    "flex w-6 flex-col-reverse gap-0.5 overflow-hidden rounded-t transition-[filter]",
                    active === i && "brightness-110",
                  )}
                  style={{ height: `${(b.metres / max) * (PLOT_HEIGHT - 20)}px` }}
                >
                  {(["swum", "planned"] as const).flatMap((part) =>
                    ZONE_KEYS.filter((z) => b[part][z] > 0).map((z) => (
                      <span
                        key={`${part}-${z}`}
                        className={cn("min-h-0.5 w-full", part === "planned" && "opacity-40")}
                        style={{ flexGrow: b[part][z], flexBasis: 0, background: zoneColor(z) }}
                      />
                    )),
                  )}
                </span>
              </span>
              <span className="border-border w-full border-t" aria-hidden />
              <span
                className={cn(
                  "mt-1.5 text-xs whitespace-nowrap",
                  b.current ? "text-foreground font-semibold" : "text-muted-foreground",
                )}
              >
                {b.label}
              </span>
              {b.sublabel ? (
                <span
                  className={cn(
                    "tabular text-[11px] leading-5",
                    b.current ? "bg-primary text-primary-foreground rounded-full px-1.5 font-semibold" : "text-muted-foreground",
                  )}
                >
                  {b.sublabel}
                </span>
              ) : null}
            </button>
          ))}
        </div>

        {shown ? (
          <div
            role="status"
            className="border-border bg-background pointer-events-none absolute top-0 z-10 w-56 max-w-[40%] rounded-md border p-2.5 text-xs shadow-lg"
            // beside the column, on the side with room
            style={
              active! < bars.length / 2
                ? { left: `${((active! + 1) / bars.length) * 100}%` }
                : { right: `${((bars.length - active!) / bars.length) * 100}%` }
            }
          >
            <p className="text-muted-foreground">{shown.title}</p>
            <p className="mb-1.5 text-base font-semibold">{metres(shown.metres)}</p>
            {shown.plannedMetres > 0 ? (
              <p className="text-muted-foreground -mt-1 mb-1.5">{t("ofWhichPlanned", { metres: metres(shown.plannedMetres) })}</p>
            ) : null}
            <ul className="flex flex-col gap-1">
              {[...ZONE_KEYS]
                .reverse()
                .filter((z) => inZone(shown, z) > 0)
                .map((z) => (
                  <li key={z} className="flex items-center gap-2">
                    <span className="h-0.5 w-3 shrink-0 rounded" style={{ background: zoneColor(z) }} aria-hidden />
                    <span className="tabular font-medium whitespace-nowrap">{metres(inZone(shown, z))}</span>
                    <span className="text-muted-foreground truncate">{name(z)}</span>
                  </li>
                ))}
            </ul>
            <p className="text-muted-foreground mt-1.5">
              {t("tooltipSessions", { count: shown.sessions, load: format.number(shown.load) })}
            </p>
          </div>
        ) : null}
      </div>

      {present.length ? (
        <figcaption className="text-muted-foreground mt-4 flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
          {present.map((z) => (
            <span key={z} className="inline-flex items-center gap-1.5">
              <span className="inline-block size-2.5 rounded-sm" style={{ background: zoneColor(z) }} aria-hidden />
              {name(z)}
            </span>
          ))}
        </figcaption>
      ) : null}
    </figure>
  );
}
