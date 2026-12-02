import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardTitle, EmptyState, PageHeader, StatCard, Table, Td, Th } from "@/components/ui/display";
import { Input, Select } from "@/components/ui/form-controls";
import { getUserContext } from "@/lib/auth/context";
import { athensToIso } from "@/lib/dates";
import { getCompetitions } from "@/features/matches/server/queries";
import { getVerifiedMatchData } from "@/features/analytics/server/queries";
import { playerStats, teamStats, type Ratio } from "@/features/analytics/domain/stats";
import { GoalkeeperStatsTable, PlayerStatsTable } from "@/features/analytics/components/stat-tables";
import { SHOT_COLORS, ShotMap } from "@/features/analytics/components/shot-map";

export async function generateMetadata() {
  return { title: (await getTranslations("analytics"))("title") };
}

const isDate = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);
const isUuid = (v?: string) => (v && /^[0-9a-f-]{36}$/i.test(v) ? v : undefined);

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ competition?: string; from?: string; to?: string; athlete?: string }>;
}) {
  const [t, format, ctx, sp] = await Promise.all([getTranslations(), getFormatter(), getUserContext(), searchParams]);
  const ts = ctx.activeTeamSeason;
  if (!ts) return <EmptyState title={t("dashboard.noTeam")} />;

  const from = isDate(sp.from);
  const to = isDate(sp.to);
  const competitionId = isUuid(sp.competition);
  const athleteId = isUuid(sp.athlete);
  const [competitions, data] = await Promise.all([
    getCompetitions(ts.organizationId, ts.seasonId),
    getVerifiedMatchData(ts.id, {
      competitionId,
      from: from ? athensToIso(from, "00:00") : undefined,
      to: to ? athensToIso(to, "23:59") : undefined,
    }),
  ]);
  const team = teamStats(
    data.events,
    data.matches.map((m) => m.id),
  );
  const { players, goalkeepers } = playerStats(data.events, data.rosters);
  const pct = (r: Ratio) => (r.rate == null ? "—" : format.number(r.rate, { style: "percent" }));
  const sub = (r: Ratio) => (r.rate == null ? t("analytics.noData") : `${r.num}/${r.den}`);
  const record = data.matches.reduce(
    (acc, m) => {
      if (m.own_score == null || m.opponent_score == null) return acc;
      if (m.own_score > m.opponent_score) acc.w++;
      else if (m.own_score < m.opponent_score) acc.l++;
      else acc.d++;
      return acc;
    },
    { w: 0, d: 0, l: 0 },
  );
  const maxPeriodGoals = Math.max(1, ...team.goalsByPeriod.flatMap((p) => [p.own, p.opp]));
  const ownShots = data.events.filter(
    (e) => e.side === "own" && e.type === "shot" && e.period !== 9 && (!athleteId || e.actor_athlete_id === athleteId),
  );
  const located = ownShots.filter((e) => e.location_x != null).length;

  return (
    <>
      <PageHeader
        title={t("analytics.title")}
        description={`${ts.teamName} · ${ts.seasonName} · ${t("analytics.verifiedOnly")}`}
      />

      <form className="mb-6 flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1 text-xs">
          {t("matches.competition")}
          <Select name="competition" defaultValue={competitionId ?? ""} className="w-56">
            <option value="">{t("common.all")}</option>
            {competitions.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </label>
        <label className="flex flex-col gap-1 text-xs">
          {t("common.from")}
          <Input type="date" name="from" defaultValue={from ?? ""} className="w-40" />
        </label>
        <label className="flex flex-col gap-1 text-xs">
          {t("common.to")}
          <Input type="date" name="to" defaultValue={to ?? ""} className="w-40" />
        </label>
        <Button type="submit" variant="secondary">
          {t("common.search")}
        </Button>
      </form>

      {data.matches.length === 0 ? (
        <EmptyState title={t("analytics.empty")} />
      ) : (
        <div className="flex flex-col gap-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label={t("analytics.record")}
              value={`${record.w}-${record.d}-${record.l}`}
              hint={t("analytics.matches", { count: team.matches })}
            />
            <StatCard
              label={t("analytics.goals")}
              value={`${team.goalsFor} – ${team.goalsAgainst}`}
              hint={t("analytics.perMatch", { value: (team.goalsFor / team.matches).toFixed(1) })}
            />
            <StatCard label={t("analytics.shooting")} value={pct(team.shooting)} hint={sub(team.shooting)} />
            <StatCard label={t("analytics.manUp")} value={pct(team.manUp)} hint={sub(team.manUp)} />
            <StatCard
              label={t("analytics.manDown")}
              value={team.manDown.efficiency == null ? "—" : format.number(team.manDown.efficiency, { style: "percent" })}
              hint={t("analytics.manDownHint", { conceded: team.manDown.conceded, situations: team.manDown.situations })}
            />
            <StatCard label={t("analytics.penalties")} value={pct(team.penalties)} hint={sub(team.penalties)} />
            <StatCard label={t("analytics.counterGoals")} value={team.counterattackGoals} />
            <StatCard
              label={t("analytics.exclusions")}
              value={`${team.exclusionsEarned} / ${team.exclusionsCommitted}`}
              hint={t("analytics.exclusionsHint")}
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardTitle>{t("analytics.goalsByPeriod")}</CardTitle>
              <ul className="flex flex-col gap-2" aria-label={t("analytics.goalsByPeriod")}>
                {team.goalsByPeriod.map((p) => (
                  <li key={p.period} className="grid grid-cols-[3rem_1fr] items-center gap-2 text-xs">
                    <span className="text-muted-foreground">
                      {p.period > 4 ? t("analytics.ot", { n: p.period - 4 }) : `${p.period}η`}
                    </span>
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-2">
                        <div className="bg-success h-3 rounded" style={{ width: `${(p.own / maxPeriodGoals) * 100}%` }} />
                        <span className="tabular">{p.own}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="bg-danger/70 h-3 rounded" style={{ width: `${(p.opp / maxPeriodGoals) * 100}%` }} />
                        <span className="tabular">{p.opp}</span>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
              <p className="text-muted-foreground mt-3 flex gap-4 text-xs">
                <span>
                  <span className="bg-success mr-1 inline-block size-2 rounded-full" /> ΝΟΒ
                </span>
                <span>
                  <span className="bg-danger/70 mr-1 inline-block size-2 rounded-full" /> {t("matches.opponent")}
                </span>
              </p>
            </Card>

            <Card>
              <CardTitle>{t("analytics.shotMap")}</CardTitle>
              <form className="mb-3 flex gap-2">
                {competitionId ? <input type="hidden" name="competition" value={competitionId} /> : null}
                {from ? <input type="hidden" name="from" value={from} /> : null}
                {to ? <input type="hidden" name="to" value={to} /> : null}
                <Select name="athlete" defaultValue={athleteId ?? ""} aria-label={t("stat.athlete")} className="max-w-64">
                  <option value="">{t("analytics.wholeTeam")}</option>
                  {data.athletes.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </Select>
                <Button type="submit" variant="secondary" size="sm">
                  {t("common.search")}
                </Button>
              </form>
              <ShotMap shots={ownShots} label={t("analytics.shotMap")} />
              <div className="text-muted-foreground mt-2 flex flex-wrap gap-3 text-xs">
                {(["goal", "saved", "missed", "blocked", "post"] as const).map((o) => (
                  <span key={o}>
                    <span className="mr-1 inline-block size-2 rounded-full" style={{ background: SHOT_COLORS[o] }} />
                    {t(`analytics.outcome.${o}`)} ({ownShots.filter((s) => s.shot_outcome === o).length})
                  </span>
                ))}
              </div>
              <p className="text-muted-foreground mt-1 text-xs">{t("analytics.located", { located, total: ownShots.length })}</p>
            </Card>
          </div>

          <Card>
            <CardTitle>{t("analytics.players")}</CardTitle>
            <PlayerStatsTable rows={players} athletes={data.athletes} />
          </Card>
          <Card>
            <CardTitle>{t("analytics.goalkeepers")}</CardTitle>
            <GoalkeeperStatsTable rows={goalkeepers} athletes={data.athletes} />
          </Card>

          <Card>
            <CardTitle>{t("analytics.matchList")}</CardTitle>
            <Table>
              <thead>
                <tr>
                  <Th>{t("common.date")}</Th>
                  <Th>{t("matches.opponent")}</Th>
                  <Th>{t("matches.competition")}</Th>
                  <Th>{t("matches.score")}</Th>
                  <Th>{t("analytics.shooting")}</Th>
                </tr>
              </thead>
              <tbody>
                {[...data.matches].reverse().map((m) => {
                  const ts2 = teamStats(
                    data.events.filter((e) => e.match_id === m.id),
                    [m.id],
                  );
                  const won = (m.own_score ?? 0) > (m.opponent_score ?? 0);
                  const lost = (m.own_score ?? 0) < (m.opponent_score ?? 0);
                  return (
                    <tr key={m.id}>
                      <Td className="tabular whitespace-nowrap">{format.dateTime(new Date(m.starts_at), "short")}</Td>
                      <Td>
                        <Link href={`/matches/${m.id}/review`} className="hover:underline">
                          {m.opponent?.short_name ?? m.opponent?.club_name}
                        </Link>
                      </Td>
                      <Td>{m.competition?.name}</Td>
                      <Td>
                        <Badge tone={won ? "success" : lost ? "danger" : "neutral"} className="tabular">
                          {m.own_score} – {m.opponent_score}
                        </Badge>
                      </Td>
                      <Td className="tabular">
                        {ts2.shooting.rate == null ? "—" : `${pct(ts2.shooting)} (${ts2.shooting.num}/${ts2.shooting.den})`}
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          </Card>
          <p className="text-muted-foreground text-xs">{t("analytics.formulas")}</p>
        </div>
      )}
    </>
  );
}
