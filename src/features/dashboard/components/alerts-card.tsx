import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import {
  Activity,
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Gauge,
  ListChecks,
  Trophy,
  UserX,
} from "lucide-react";
import { Card, CardTitle } from "@/components/ui/display";
import type { Alert } from "../domain/alerts";

const ICON = {
  absences: UserX,
  loadSpike: Gauge,
  ergoMissing: ClipboardList,
  matchPlan: AlertTriangle,
  sessionPlan: CalendarClock,
  overload: Activity,
  sessionClose: ListChecks,
  sessionCloseOlder: ListChecks,
  matchResult: Trophy,
} as const;

/** Maximum alerts shown before collapsing the rest into a count. */
const MAX_SHOWN = 8;

export async function AlertsCard({ alerts }: { alerts: Alert[] }) {
  const [t, tItem, format] = await Promise.all([
    getTranslations("alerts"),
    getTranslations("training.finish.item"),
    getFormatter(),
  ]);
  const when = (iso: string) => `${format.dateTime(new Date(iso), "weekday")} ${format.dateTime(new Date(iso), "time")}`;
  const text = (a: Alert) => {
    switch (a.kind) {
      case "absences":
        return t("absences", { name: a.name, count: a.count });
      case "loadSpike":
        return t("loadSpike", { pct: a.pct });
      case "ergoMissing":
        return t("ergoMissing", {
          date: format.dateTime(new Date(`${a.date}T12:00:00Z`), { day: "numeric", month: "short" }),
          title: a.title ?? "",
        });
      case "matchPlan":
        return t(a.hasDraft ? "matchPlanDraft" : "matchPlanNone", { opponent: a.opponent, when: when(a.startsAt) });
      case "sessionClose":
        return a.missing.length > 0
          ? t("sessionClose", { when: when(a.startsAt), items: a.missing.map((m) => tItem(m)).join(", ") })
          : t("sessionCloseOnly", { when: when(a.startsAt) });
      case "sessionCloseOlder":
        return t("sessionCloseOlder", { count: a.count });
      case "matchResult":
        return t("matchResult", { opponent: a.opponent, when: when(a.startsAt) });
      case "sessionPlan":
        return t("sessionPlan", { when: when(a.startsAt) });
      case "overload": {
        const reasons = [
          a.ratio != null ? t("overloadRatio", { ratio: format.number(a.ratio, { maximumFractionDigits: 2 }) }) : null,
          a.hardSessions ? t("overloadHard", { count: a.hardSessions }) : null,
        ].filter(Boolean);
        return t(a.danger ? "overloadDanger" : "overloadWarning", { name: a.name, reason: reasons.join(" · ") });
      }
    }
  };
  const shown = alerts.slice(0, MAX_SHOWN);

  return (
    <Card className="lg:col-span-3" data-testid="dashboard-alerts">
      <CardTitle>{t("title")}</CardTitle>
      {alerts.length === 0 ? (
        <p className="text-muted-foreground flex items-center gap-2 text-sm">
          <CheckCircle2 className="text-success size-4" aria-hidden /> {t("none")}
        </p>
      ) : (
        <ul className="divide-border flex flex-col divide-y">
          {shown.map((a, i) => {
            const Icon = ICON[a.kind];
            return (
              <li key={`${a.kind}-${a.href}-${i}`}>
                <Link
                  href={a.href}
                  className="hover:text-primary flex items-center gap-3 py-2 text-sm max-lg:min-h-11"
                  data-kind={a.kind}
                >
                  <Icon
                    className={
                      a.kind === "matchPlan" || a.kind === "absences" || (a.kind === "overload" && a.danger)
                        ? "text-danger size-4"
                        : "text-warning size-4"
                    }
                    aria-hidden
                  />
                  <span>{text(a)}</span>
                </Link>
              </li>
            );
          })}
          {alerts.length > shown.length ? (
            <li className="text-muted-foreground py-2 text-xs">{t("more", { count: alerts.length - shown.length })}</li>
          ) : null}
        </ul>
      )}
    </Card>
  );
}
