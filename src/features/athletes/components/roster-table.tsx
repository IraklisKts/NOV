"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Badge, CapToken, EmptyState, Table, Td, Th } from "@/components/ui/display";
import { Input } from "@/components/ui/form-controls";
import { normalizeSearch } from "@/lib/utils";
import { ageOn } from "@/lib/dates";

type Row = {
  id: string;
  roster_role: "regular" | "guest" | "trial";
  cap_number: number | null;
  athlete: {
    id: string;
    first_name: string;
    last_name: string;
    date_of_birth: string;
    position: string;
    status: "active" | "injured" | "inactive" | "left_club";
    archived_at: string | null;
  };
};

const statusTone = { active: "success", injured: "warning", inactive: "neutral", left_club: "neutral" } as const;

export function RosterTable({ rows }: { rows: Row[] }) {
  const t = useTranslations();
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    const q = normalizeSearch(query);
    if (!q) return rows;
    return rows.filter((r) => normalizeSearch(`${r.athlete.first_name} ${r.athlete.last_name}`).includes(q));
  }, [rows, query]);

  if (rows.length === 0) return <EmptyState title={t("athletes.empty")} />;

  return (
    <div className="flex flex-col gap-3">
      <Input
        type="search"
        placeholder={t("athletes.searchPlaceholder")}
        aria-label={t("common.search")}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        className="max-w-sm"
      />
      <p className="text-muted-foreground text-xs">{t("athletes.count", { count: filtered.length })}</p>
      {filtered.length === 0 ? (
        <EmptyState title={t("athletes.noResults")} />
      ) : (
        <Table>
          <thead>
            <tr>
              <Th className="w-12">#</Th>
              <Th>{t("common.name")}</Th>
              <Th>{t("athletes.position")}</Th>
              <Th className="hidden sm:table-cell">{t("athletes.age")}</Th>
              <Th>{t("athletes.status")}</Th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((r) => (
              <tr key={r.id} className="hover:bg-surface/60">
                <Td>
                  <CapToken number={r.cap_number} goalkeeper={r.athlete.position === "goalkeeper"} />
                </Td>
                <Td>
                  <Link href={`/athletes/${r.athlete.id}`} className="font-medium hover:underline">
                    {r.athlete.last_name} {r.athlete.first_name}
                  </Link>
                  {r.roster_role !== "regular" ? <Badge className="ml-2">{t(`rosterRole.${r.roster_role}`)}</Badge> : null}
                </Td>
                <Td>{t(`positions.${r.athlete.position}` as "positions.driver")}</Td>
                <Td className="tabular hidden sm:table-cell">{ageOn(r.athlete.date_of_birth)}</Td>
                <Td>
                  <Badge tone={statusTone[r.athlete.status]}>{t(`athleteStatus.${r.athlete.status}`)}</Badge>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </div>
  );
}
