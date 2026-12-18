import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { CalendarRange, Trophy } from "lucide-react";
import { Badge, Card, CardTitle } from "@/components/ui/display";
import { cn } from "@/lib/utils";
import type { PhaseState } from "../domain/phases";

function rangeFormatter(format: Awaited<ReturnType<typeof getFormatter>>) {
  const d = (date: string) => new Date(`${date}T12:00:00Z`);
  return (p: PhaseState) =>
    p.startsOn === p.endsOn
      ? format.dateTime(d(p.startsOn), { weekday: "short", day: "numeric", month: "short" })
      : format.dateTimeRange(d(p.startsOn), d(p.endsOn), { day: "numeric", month: "short", year: "numeric" });
}

/** One phase: dates, countdown and whether opponents/matches are known yet. */
async function PhaseRow({ p }: { p: PhaseState }) {
  const [t, format] = await Promise.all([getTranslations("competitions"), getFormatter()]);
  const range = rangeFormatter(format)(p);
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 py-2">
      <span className="flex min-w-0 items-center gap-2">
        <Trophy className={cn("size-4 shrink-0", p.ongoing || p.daysToStart <= 7 ? "text-danger" : "text-warning")} aria-hidden />
        <span className="min-w-0">
          <span className="font-medium">{p.title}</span>
          <span className="text-muted-foreground block text-xs">
            <CalendarRange className="mr-1 inline size-3" aria-hidden />
            {range}
          </span>
        </span>
      </span>
      <span className="flex flex-wrap items-center gap-1.5 text-xs">
        <Badge tone={p.ongoing ? "danger" : p.daysToStart <= 7 ? "warning" : "neutral"}>
          {p.ongoing ? t("ongoing") : t("inDays", { count: p.daysToStart })}
        </Badge>
        <Badge tone={p.matchCount ? "success" : "neutral"}>
          {p.matchCount ? t("matchesEntered", { count: p.matchCount }) : t("opponentsUnknown")}
        </Badge>
      </span>
    </li>
  );
}

/** Home-page reminder: phases that start within the club's notice window (or are under way). */
export async function CompetitionNotice({ phases, noticeDays }: { phases: PhaseState[]; noticeDays: number }) {
  if (phases.length === 0) return null;
  const t = await getTranslations("competitions");
  return (
    <Card className="border-warning/40 bg-warning/5 mb-6" data-testid="competition-notice">
      <CardTitle className="flex items-center gap-2">
        <Trophy className="text-warning size-5" aria-hidden /> {t("noticeTitle")}
      </CardTitle>
      <ul className="divide-border flex flex-col divide-y text-sm">
        {phases.map((p) => (
          <PhaseRow key={p.id} p={p} />
        ))}
      </ul>
      <p className="text-muted-foreground mt-2 text-xs">
        {t("noticeHint", { days: noticeDays })}{" "}
        <Link href="/matches" className="text-primary hover:underline">
          {t("toMatches")}
        </Link>
      </p>
    </Card>
  );
}

/** Matches page: every upcoming phase, with or without opponents. */
export async function PhasesCard({ phases }: { phases: PhaseState[] }) {
  const t = await getTranslations("competitions");
  return (
    <Card className="mb-6">
      <CardTitle>{t("phasesTitle")}</CardTitle>
      {phases.length === 0 ? (
        <p className="text-muted-foreground text-sm">{t("noPhases")}</p>
      ) : (
        <ul className="divide-border flex flex-col divide-y text-sm">
          {phases.map((p) => (
            <PhaseRow key={p.id} p={p} />
          ))}
        </ul>
      )}
      <p className="text-muted-foreground mt-2 text-xs">{t("phasesHint")}</p>
    </Card>
  );
}
