import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { EmptyState, Table, Td, Th } from "@/components/ui/display";
import type { GoalkeeperStats, PlayerStats, Ratio } from "../domain/stats";

type Named = { id: string; name: string; cap?: number | null };

/** Shows a rate with its numerator/denominator, or "—" when there is no denominator. */
async function RatioCell({ r }: { r: Ratio }) {
  const format = await getFormatter();
  if (r.rate == null) return <span className="text-muted-foreground">—</span>;
  return (
    <span className="tabular whitespace-nowrap">
      {format.number(r.rate, { style: "percent" })}{" "}
      <span className="text-muted-foreground text-xs">
        ({r.num}/{r.den})
      </span>
    </span>
  );
}

export async function PlayerStatsTable({
  rows,
  athletes,
  linkAthletes = true,
}: {
  rows: PlayerStats[];
  athletes: Named[];
  linkAthletes?: boolean;
}) {
  const t = await getTranslations("stat");
  if (rows.length === 0) return <EmptyState title="—" />;
  const name = new Map(athletes.map((a) => [a.id, a]));
  const sorted = [...rows].sort((a, b) => b.goals - a.goals || b.shots - a.shots);
  return (
    <Table>
      <thead>
        <tr>
          <Th>{t("athlete")}</Th>
          <Th className="text-right">{t("games")}</Th>
          <Th className="text-right">{t("goals")}</Th>
          <Th className="text-right">{t("shots")}</Th>
          <Th>{t("shooting")}</Th>
          <Th className="text-right">{t("assists")}</Th>
          <Th className="text-right">{t("steals")}</Th>
          <Th className="text-right">{t("turnovers")}</Th>
          <Th className="text-right">{t("blocks")}</Th>
          <Th className="text-right">{t("exclusions")}</Th>
          <Th className="text-right">{t("exclusionsEarned")}</Th>
          <Th>{t("penalties")}</Th>
        </tr>
      </thead>
      <tbody className="tabular">
        {sorted.map((p) => {
          const a = name.get(p.athleteId);
          return (
            <tr key={p.athleteId}>
              <Td className="whitespace-nowrap">
                {a?.cap != null ? <span className="text-muted-foreground mr-1">#{a.cap}</span> : null}
                {linkAthletes ? (
                  <Link href={`/athletes/${p.athleteId}`} className="hover:underline">
                    {a?.name ?? "—"}
                  </Link>
                ) : (
                  (a?.name ?? "—")
                )}
              </Td>
              <Td className="text-right">{p.games}</Td>
              <Td className="text-right font-semibold">{p.goals}</Td>
              <Td className="text-right">{p.shots}</Td>
              <Td>
                <RatioCell r={p.shooting} />
              </Td>
              <Td className="text-right">{p.assists}</Td>
              <Td className="text-right">{p.steals}</Td>
              <Td className="text-right">{p.turnovers}</Td>
              <Td className="text-right">{p.blocks}</Td>
              <Td className="text-right">{p.exclusions}</Td>
              <Td className="text-right">{p.exclusionsEarned}</Td>
              <Td>
                <RatioCell r={p.penalties} />
              </Td>
            </tr>
          );
        })}
      </tbody>
    </Table>
  );
}

export async function GoalkeeperStatsTable({ rows, athletes }: { rows: GoalkeeperStats[]; athletes: Named[] }) {
  const t = await getTranslations("stat");
  if (rows.length === 0) return null;
  const name = new Map(athletes.map((a) => [a.id, a]));
  return (
    <Table>
      <thead>
        <tr>
          <Th>{t("athlete")}</Th>
          <Th className="text-right">{t("games")}</Th>
          <Th className="text-right">{t("shotsFaced")}</Th>
          <Th className="text-right">{t("saves")}</Th>
          <Th className="text-right">{t("goalsConceded")}</Th>
          <Th>{t("savePct")}</Th>
          <Th className="text-right">{t("penaltySaves")}</Th>
        </tr>
      </thead>
      <tbody className="tabular">
        {rows.map((g) => (
          <tr key={g.athleteId}>
            <Td>{name.get(g.athleteId)?.name ?? "—"}</Td>
            <Td className="text-right">{g.games}</Td>
            <Td className="text-right">{g.shotsFaced}</Td>
            <Td className="text-right font-semibold">{g.saves}</Td>
            <Td className="text-right">{g.goalsConceded}</Td>
            <Td>
              <RatioCell r={g.savePct} />
            </Td>
            <Td className="text-right">
              {g.penaltySaves}/{g.penaltiesFaced}
            </Td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

export { RatioCell };
