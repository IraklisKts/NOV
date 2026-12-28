import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/display";
import type { ContentSplit, Phase, ZoneSplit } from "../domain/plan";

/** Theme-aware zone colours (globals.css), Z1 first. */
export const ZONE_COLORS = ["var(--zone-1)", "var(--zone-2)", "var(--zone-3)", "var(--zone-4)", "var(--zone-5)"] as const;
export const CONTENT_KEYS = ["swimLong", "swimShort", "technique", "tactics", "games"] as const;
export const CONTENT_COLORS: Record<keyof ContentSplit, string> = {
  swimLong: "#38bdf8",
  swimShort: "#0ea5e9",
  technique: "#a78bfa",
  tactics: "#f59e0b",
  games: "#22c55e",
};

const PHASE_TONE: Record<Phase, "info" | "primary" | "warning" | "success" | "danger" | "neutral"> = {
  general_prep: "info",
  specific_prep: "primary",
  pre_competition: "warning",
  taper: "success",
  competition: "danger",
  recovery: "neutral",
};

export function PhaseBadge({ phase }: { phase: Phase }) {
  const t = useTranslations("periodization");
  return <Badge tone={PHASE_TONE[phase]}>{t(`phase.${phase}`)}</Badge>;
}

/** Stacked horizontal bar (zones Z1–Z5 or content split). */
export function SplitBar({
  parts,
  className = "h-2 w-28",
}: {
  parts: { label: string; value: number; color: string }[];
  className?: string;
}) {
  const title = parts.map((p) => `${p.label} ${p.value}%`).join(" · ");
  return (
    <div className={`flex overflow-hidden rounded ${className}`} role="img" aria-label={title} title={title}>
      {parts.map((p) => (p.value ? <div key={p.label} style={{ width: `${p.value}%`, background: p.color }} /> : null))}
    </div>
  );
}

export function ZoneBar({ zones, className }: { zones: ZoneSplit; className?: string }) {
  return (
    <SplitBar className={className} parts={zones.map((v, i) => ({ label: `Z${i + 1}`, value: v, color: ZONE_COLORS[i] }))} />
  );
}

export function ContentBar({ content, className }: { content: ContentSplit; className?: string }) {
  const t = useTranslations("periodization");
  return (
    <SplitBar
      className={className}
      parts={CONTENT_KEYS.map((k) => ({ label: t(`contentKind.${k}`), value: content[k], color: CONTENT_COLORS[k] }))}
    />
  );
}

export function LoadMeter({ load }: { load: number }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="bg-border inline-block h-2 w-16 overflow-hidden rounded">
        <span className="bg-primary block h-full" style={{ width: `${load * 10}%` }} />
      </span>
      <span className="tabular text-xs">{load}</span>
    </span>
  );
}

export function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <p className="text-muted-foreground flex flex-wrap gap-3 text-xs">
      {items.map((i) => (
        <span key={i.label} className="inline-flex items-center gap-1">
          <span className="inline-block size-2 rounded-full" style={{ background: i.color }} />
          {i.label}
        </span>
      ))}
    </p>
  );
}
