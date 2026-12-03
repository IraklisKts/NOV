import Link from "next/link";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { Button, ButtonLink } from "@/components/ui/button";
import { Badge, Card, CardTitle, EmptyState, PageHeader, StatCard, Table, Td, Th } from "@/components/ui/display";
import { Select } from "@/components/ui/form-controls";
import { getUserContext } from "@/lib/auth/context";
import { athensToday } from "@/lib/dates";
import { cn } from "@/lib/utils";
import {
  getErgoSessions,
  getErgoTests,
  getRosterOn,
  getSeasonResults,
  getTargets,
  getTeamAgeGroup,
} from "@/features/ergometrics/server/queries";
import { bestOf, formatValue, improvement, mean, targetLevel } from "@/features/ergometrics/domain/values";
import { LEVEL_TINT } from "@/features/ergometrics/components/level-legend";
import { ProgressChart, type Series } from "@/features/ergometrics/components/progress-chart";

export async function generateMetadata() {
  return { title: (await getTranslations("ergo"))("title") };
}

const isUuid = (v?: string) => (v && /^[0-9a-f-]{36}$/i.test(v) ? v : undefined);

export default async function ErgometricsPage({
  searchParams,
}: {
  searchParams: Promise<{ test?: string; athlete?: string; vs?: string }>;
}) {
  const [t, format, locale, ctx, sp] = await Promise.all([
    getTranslations(),
    getFormatter(),
    getLocale(),
    getUserContext(),
    searchParams,
  ]);
  const ts = ctx.activeTeamSeason;
  if (!ts) return <EmptyState title={t("dashboard.noTeam")} />;

  const [sessions, tests, results, roster, ageGroup] = await Promise.all([
    getErgoSessions(ts.id),
    getErgoTests(ts.organizationId, true),
    getSeasonResults(ts.id),
    getRosterOn(ts.id, athensToday()),
    getTeamAgeGroup(ts.id),
  ]);
  const targets = await getTargets(ageGroup?.id);
  const testName = (x: { name_el: string; name_en: string }) => (locale === "en" ? x.name_en : x.name_el);
  const testedIds = new Set(results.map((r) => r.test_id));
  const testedTests = tests.filter((x) => testedIds.has(x.id));
  const test = testedTests.find((x) => x.id === isUuid(sp.test)) ?? testedTests[0];
  const athleteId = isUuid(sp.athlete);
  const vsId = athleteId ? isUuid(sp.vs) : undefined;
  const fmtDate = (d: string) => format.dateTime(new Date(`${d}T12:00:00Z`), { day: "numeric", month: "short" });

  const actions = (
    <div className="flex flex-wrap gap-2">
      <ButtonLink href="/ergometrics/tests" variant="secondary">
        {t("ergo.catalog")}
      </ButtonLink>
      {results.length ? (
        <ButtonLink href="/ergometrics/export" variant="secondary" prefetch={false}>
          {t("common.exportCsv")}
        </ButtonLink>
      ) : null}
      {ts.canCoach ? <ButtonLink href="/ergometrics/new">{t("ergo.newSession")}</ButtonLink> : null}
    </div>
  );

  // Progress for the selected test
  let progress = null;
  if (test) {
    const rows = results.filter((r) => r.test_id === test.id);
    const dates = [...new Set(rows.map((r) => r.test_date))].sort();
    const names = new Map(roster.map((a) => [a.id, a]));
    const byAthlete = new Map<string, typeof rows>();
    for (const r of rows) byAthlete.set(r.athlete_id, [...(byAthlete.get(r.athlete_id) ?? []), r]);
    const fmt = (v: number | null) => formatValue(v, test.unit, test.decimals, locale);
    const teamMean: Series = {
      label: t("ergo.teamAverage"),
      color: "#8a8fa3",
      dashed: true,
      points: dates.map((d) => ({ date: d, value: mean(rows.filter((r) => r.test_date === d).map((r) => r.value))! })),
    };
    const teamBest: Series = {
      label: t("ergo.teamBest"),
      color: "#16a34a",
      points: dates.map((d) => ({
        date: d,
        value: bestOf(
          rows.filter((r) => r.test_date === d).map((r) => r.value),
          test.better,
        )!,
      })),
    };
    const target = targets[test.id];
    const picked: [string, string][] = [];
    if (athleteId) picked.push([athleteId, "#e30613"]);
    if (vsId && vsId !== athleteId) picked.push([vsId, "#2563eb"]);
    const athleteSeries: Series[] = picked.map(([id, color]) => ({
      label: names.get(id)?.name ?? t("ergo.athlete"),
      color,
      points: (byAthlete.get(id) ?? []).map((r) => ({ date: r.test_date, value: r.value })),
    }));
    const table = [...byAthlete.entries()]
      .map(([id, list]) => {
        const first = list[0].value;
        const latest = list[list.length - 1].value;
        return {
          id,
          name: names.get(id)?.name ?? "—",
          cap: names.get(id)?.cap ?? null,
          latest,
          latestDate: list[list.length - 1].test_date,
          best: bestOf(
            list.map((r) => r.value),
            test.better,
          )!,
          change: list.length > 1 ? improvement(latest, first, test.better, test.decimals) : null,
          count: list.length,
        };
      })
      .sort((a, b) => (test.better === "lower" ? a.best - b.best : b.best - a.best));
    const latestDate = dates[dates.length - 1];
    const latestMean = mean(rows.filter((r) => r.test_date === latestDate).map((r) => r.value));
    const prevDate = dates[dates.length - 2];
    const prevMean = prevDate ? mean(rows.filter((r) => r.test_date === prevDate).map((r) => r.value)) : null;
    const meanChange =
      latestMean != null && prevMean != null ? improvement(latestMean, prevMean, test.better, test.decimals) : null;
    const improvedCount = table.filter((r) => (r.change ?? 0) > 0).length;
    const atTargetCount = target ? table.filter((r) => targetLevel(r.latest, target, test.better) === "target").length : 0;

    progress = (
      <Card>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <CardTitle className="mb-0">{t("ergo.progress")}</CardTitle>
          <form className="flex flex-wrap gap-2">
            <Select name="test" defaultValue={test.id} aria-label={t("ergo.test")} className="h-9 w-64">
              {testedTests.map((x) => (
                <option key={x.id} value={x.id}>
                  {testName(x)}
                </option>
              ))}
            </Select>
            <Select name="athlete" defaultValue={athleteId ?? ""} aria-label={t("ergo.athlete")} className="h-9 w-56">
              <option value="">{t("ergo.wholeTeam")}</option>
              {roster.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </Select>
            {athleteId ? (
              <Select name="vs" defaultValue={vsId ?? ""} aria-label={t("ergo.compareWith")} className="h-9 w-56">
                <option value="">{t("ergo.compareNone")}</option>
                {roster
                  .filter((a) => a.id !== athleteId)
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {t("ergo.compareWith")}: {a.name}
                    </option>
                  ))}
              </Select>
            ) : null}
            <Button type="submit" variant="secondary" size="sm" className="h-9">
              {t("common.search")}
            </Button>
          </form>
        </div>

        <div className={cn("mb-4 grid gap-3", target ? "sm:grid-cols-4" : "sm:grid-cols-3")}>
          <StatCard label={t("ergo.latestAverage")} value={fmt(latestMean)} hint={latestDate ? fmtDate(latestDate) : undefined} />
          <StatCard
            label={t("ergo.vsPrevious")}
            value={
              meanChange == null ? (
                "—"
              ) : (
                <span className={meanChange > 0 ? "text-success" : meanChange < 0 ? "text-danger" : undefined}>
                  {meanChange > 0 ? "▲" : meanChange < 0 ? "▼" : ""} {fmt(Math.abs(meanChange))}
                </span>
              )
            }
            hint={test.better === "lower" ? t("ergo.lowerBetter") : t("ergo.higherBetter")}
          />
          <StatCard
            label={t("ergo.improved")}
            value={`${improvedCount}/${table.filter((r) => r.change != null).length}`}
            hint={t("ergo.improvedHint")}
          />
          {target ? (
            <StatCard
              label={t("ergo.atTarget")}
              value={`${atTargetCount}/${table.length}`}
              hint={`${t("ergo.targetShort")} ${fmt(target.target)}`}
            />
          ) : null}
        </div>

        <ProgressChart
          series={[teamMean, teamBest, ...athleteSeries]}
          better={test.better}
          format={(v) => fmt(v)}
          formatDate={fmtDate}
          label={`${t("ergo.progress")}: ${testName(test)}`}
          reference={target ? { value: target.target, label: t("ergo.targetLine") } : undefined}
        />
        <p className="text-muted-foreground mt-1 flex flex-wrap gap-4 text-xs">
          {[teamMean, teamBest, ...athleteSeries].map((s) => (
            <span key={s.label} className="inline-flex items-center gap-1">
              <span className="inline-block h-0.5 w-4" style={{ background: s.color }} /> {s.label}
            </span>
          ))}
          <span>{t("ergo.upIsBetter")}</span>
        </p>

        <div className="mt-4">
          <Table>
            <thead>
              <tr>
                <Th>#</Th>
                <Th>{t("ergo.athlete")}</Th>
                <Th className="text-right">{t("ergo.best")}</Th>
                <Th className="text-right">{t("ergo.latest")}</Th>
                <Th className="text-right">{t("ergo.seasonChange")}</Th>
                <Th className="text-right">{t("ergo.attempts")}</Th>
              </tr>
            </thead>
            <tbody>
              {table.map((r, i) => (
                <tr key={r.id} className={cn((r.id === athleteId || r.id === vsId) && "bg-surface")}>
                  <Td className="tabular">{i + 1}</Td>
                  <Td>
                    <Link
                      href={
                        athleteId && athleteId !== r.id
                          ? `/ergometrics?test=${test.id}&athlete=${athleteId}&vs=${r.id}`
                          : `/ergometrics?test=${test.id}&athlete=${r.id}`
                      }
                      className="hover:underline"
                    >
                      {r.name}
                    </Link>
                  </Td>
                  <Td className="tabular text-right font-semibold">{fmt(r.best)}</Td>
                  <Td className={cn("tabular text-right", target && LEVEL_TINT[targetLevel(r.latest, target, test.better)!])}>
                    {fmt(r.latest)} <span className="text-muted-foreground text-xs">({fmtDate(r.latestDate)})</span>
                  </Td>
                  <Td
                    className={cn(
                      "tabular text-right",
                      r.change != null && r.change > 0 && "text-success",
                      r.change != null && r.change < 0 && "text-danger",
                    )}
                  >
                    {r.change == null ? "—" : `${r.change > 0 ? "▲" : r.change < 0 ? "▼" : ""} ${fmt(Math.abs(r.change))}`}
                  </Td>
                  <Td className="tabular text-right">{r.count}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </div>
      </Card>
    );
  }

  return (
    <>
      <PageHeader title={t("ergo.title")} description={`${ts.teamName} · ${ts.seasonName}`} actions={actions} />
      {sessions.length === 0 ? (
        <EmptyState
          title={t("ergo.empty")}
          action={ts.canCoach ? <ButtonLink href="/ergometrics/new">{t("ergo.newSession")}</ButtonLink> : undefined}
        />
      ) : (
        <div className="flex flex-col gap-6">
          <Card>
            <CardTitle>{t("ergo.sessions")}</CardTitle>
            <Table>
              <thead>
                <tr>
                  <Th>{t("common.date")}</Th>
                  <Th>{t("ergo.sessionTitle")}</Th>
                  <Th className="text-right">{t("ergo.testsCount")}</Th>
                  <Th className="text-right">{t("ergo.resultsCount")}</Th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((s) => (
                  <tr key={s.id}>
                    <Td className="tabular whitespace-nowrap">
                      <Link href={`/ergometrics/${s.id}`} className="font-medium hover:underline">
                        {format.dateTime(new Date(`${s.test_date}T12:00:00Z`), { dateStyle: "medium" })}
                      </Link>
                    </Td>
                    <Td>{s.title ?? <span className="text-muted-foreground">{t("ergo.untitled")}</span>}</Td>
                    <Td className="tabular text-right">{s.testCount}</Td>
                    <Td className="tabular text-right">
                      {s.resultCount === 0 ? <Badge tone="warning">{t("ergo.noResultsYet")}</Badge> : s.resultCount}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>
          {progress}
        </div>
      )}
    </>
  );
}
