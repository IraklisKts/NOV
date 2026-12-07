import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { AlertTriangle } from "lucide-react";
import { Alert, Badge, Card, CardTitle, Table, Td, Th } from "@/components/ui/display";
import { cn } from "@/lib/utils";
import { RATIO_DANGER, RATIO_WARNING, HARD_EFFORT, HARD_SESSIONS, type AthleteLoad } from "../domain/athlete-load";

type Row = AthleteLoad & { id: string; name: string };

/** Per-athlete load (last 7 / 28 days) with overload warnings. */
export async function AthleteLoadCard({ rows }: { rows: Row[] }) {
  const [t, format] = await Promise.all([getTranslations("training.athleteLoad"), getFormatter()]);
  const flagged = rows.filter((r) => r.level);
  const hasData = rows.some((r) => r.acute > 0 || r.chronicWeekly > 0);
  const num = (n: number) => format.number(n, { maximumFractionDigits: 2 });
  const reasonText = (r: Row) =>
    r.reasons
      .map((x) => (x === "ratio" ? t("reasonRatio", { ratio: num(r.ratio ?? 0) }) : t("reasonHard", { count: r.hard7 })))
      .join(" · ");

  return (
    <Card id="athletes">
      <CardTitle>{t("title")}</CardTitle>
      <p className="text-muted-foreground mb-3 text-xs">{t("hint")}</p>
      {flagged.length ? (
        <div className="mb-3">
          <Alert
            tone={flagged.some((r) => r.level === "danger") ? "danger" : "warning"}
            title={t("alertTitle", { count: flagged.length })}
          >
            <ul className="mt-1 flex flex-col gap-0.5">
              {flagged.map((r) => (
                <li key={r.id}>
                  <Link href={`/athletes/${r.id}`} className="font-medium hover:underline">
                    {r.name}
                  </Link>
                  : {reasonText(r)}
                </li>
              ))}
            </ul>
          </Alert>
        </div>
      ) : null}
      {!hasData ? (
        <p className="text-muted-foreground text-sm">{t("noData")}</p>
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>{t("athlete")}</Th>
              <Th className="text-right">{t("sessions7")}</Th>
              <Th className="text-right">{t("acute")}</Th>
              <Th className="text-right">{t("chronic")}</Th>
              <Th className="text-right">{t("rpe7")}</Th>
              <Th className="text-right">{t("ratio")}</Th>
              <Th>{t("status")}</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className={cn(r.level === "danger" && "bg-danger/5", r.level === "warning" && "bg-warning/5")}>
                <Td className="whitespace-nowrap">
                  <Link href={`/athletes/${r.id}`} className="hover:underline">
                    {r.name}
                  </Link>
                </Td>
                <Td className="tabular text-right">{r.sessions7}</Td>
                <Td className="tabular text-right">{Math.round(r.acute)}</Td>
                <Td className="tabular text-right">{Math.round(r.chronicWeekly)}</Td>
                <Td className="tabular text-right">
                  {r.rpe7 == null ? "—" : format.number(r.rpe7, { maximumFractionDigits: 1 })}
                </Td>
                <Td className="tabular text-right">{r.ratio == null ? "—" : num(r.ratio)}</Td>
                <Td>
                  {r.level ? (
                    <Badge tone={r.level === "danger" ? "danger" : "warning"} title={reasonText(r)}>
                      <AlertTriangle className="size-3" aria-hidden />
                      {t(r.level)}
                    </Badge>
                  ) : (
                    <span className="text-muted-foreground text-xs">{t("ok")}</span>
                  )}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      <p className="text-muted-foreground mt-3 text-xs">
        {t("rule", {
          warning: num(RATIO_WARNING),
          danger: num(RATIO_DANGER),
          hard: HARD_EFFORT,
          count: HARD_SESSIONS,
        })}
      </p>
    </Card>
  );
}
