import { notFound } from "next/navigation";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardTitle, PageHeader, Table, Td, Th } from "@/components/ui/display";
import { getUserContext } from "@/lib/auth/context";
import {
  getErgoSession,
  getErgoTests,
  getPriorResults,
  getRosterOn,
  getTargets,
  getTeamAgeGroup,
} from "@/features/ergometrics/server/queries";
import { createClient } from "@/lib/supabase/server";
import { bestOf, formatValue, mean, targetLevel } from "@/features/ergometrics/domain/values";
import { LevelLegend } from "@/features/ergometrics/components/level-legend";
import { EnduranceAnalysis } from "@/features/ergometrics/components/endurance-analysis";
import { EntryGrid } from "@/features/ergometrics/components/entry-grid";
import { AddTestToSession, DeleteSessionButton, SessionDetailsForm } from "@/features/ergometrics/components/session-actions";

export async function generateMetadata() {
  return { title: (await getTranslations("ergo"))("title") };
}

export default async function ErgoSessionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [t, format, locale, ctx, session] = await Promise.all([
    getTranslations(),
    getFormatter(),
    getLocale(),
    getUserContext(),
    getErgoSession(id),
  ]);
  if (!session) notFound();
  const access = ctx.teamSeasons.find((x) => x.id === session.team_season_id);
  const canCoach = Boolean(access?.canCoach) && access?.seasonStatus !== "archived";
  const canManage = Boolean(access?.canManage) && access?.seasonStatus !== "archived";

  const supabase = await createClient();
  const [roster, resultsRes, catalog, ageGroup] = await Promise.all([
    getRosterOn(session.team_season_id, session.test_date),
    supabase.from("ergo_results").select("athlete_id, test_id, value").eq("session_id", id),
    access ? getErgoTests(access.organizationId) : Promise.resolve([]),
    getTeamAgeGroup(session.team_season_id),
  ]);
  const targets = await getTargets(ageGroup?.id);
  const hasTargets = session.tests.some((x) => targets[x.id]);
  const initial = Object.fromEntries((resultsRes.data ?? []).map((r) => [`${r.athlete_id}:${r.test_id}`, Number(r.value)]));
  const { previous, priorBest } = await getPriorResults(
    roster.map((a) => a.id),
    session.tests,
    session.test_date,
  );
  const name = (x: { name_el: string; name_en: string }) => (locale === "en" ? x.name_en : x.name_el);
  const date = format.dateTime(new Date(`${session.test_date}T12:00:00Z`), { dateStyle: "full" });
  const inSession = new Set(session.tests.map((x) => x.id));

  return (
    <>
      <PageHeader
        title={session.title ?? t("ergo.title")}
        description={date}
        actions={
          <div className="flex gap-2">
            <ButtonLink href={`/ergometrics/${id}/sheet`} variant="secondary">
              {t("ergo.printSheet")}
            </ButtonLink>
            <ButtonLink href="/ergometrics" variant="secondary">
              {t("common.back")}
            </ButtonLink>
          </div>
        }
      />
      <div className="flex flex-col gap-6">
        <Card>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="mb-0">{t("ergo.results")}</CardTitle>
            {canCoach ? <AddTestToSession sessionId={id} available={catalog.filter((x) => !inSession.has(x.id))} /> : null}
          </div>
          {canCoach ? <p className="text-muted-foreground mb-3 text-xs">{t("ergo.entryHelp")}</p> : null}
          <EntryGrid
            sessionId={id}
            canEdit={canCoach}
            tests={session.tests.map((x) => ({
              id: x.id,
              name: name(x),
              unit: x.unit,
              better: x.better,
              decimals: x.decimals,
            }))}
            athletes={roster}
            initial={initial}
            previous={previous}
            priorBest={priorBest}
            targets={targets}
          />
          {hasTargets ? <LevelLegend className="mt-3" /> : null}
        </Card>

        <EnduranceAnalysis tests={session.tests} athletes={roster} results={initial} />

        <Card>
          <CardTitle>{t("ergo.summary")}</CardTitle>
          <Table>
            <thead>
              <tr>
                <Th>{t("ergo.test")}</Th>
                <Th className="text-right">{t("ergo.tested")}</Th>
                <Th className="text-right">{t("ergo.average")}</Th>
                <Th className="text-right">{t("ergo.best")}</Th>
                {hasTargets ? <Th className="text-right">{t("ergo.atTarget")}</Th> : null}
              </tr>
            </thead>
            <tbody>
              {session.tests.map((x) => {
                const vals = Object.entries(initial)
                  .filter(([k]) => k.endsWith(`:${x.id}`))
                  .map(([, v]) => v);
                return (
                  <tr key={x.id}>
                    <Td>
                      {name(x)}
                      {x.protocol ? <p className="text-muted-foreground text-xs">{x.protocol}</p> : null}
                    </Td>
                    <Td className="tabular text-right">
                      {vals.length}/{roster.length}
                    </Td>
                    <Td className="tabular text-right">{formatValue(mean(vals), x.unit, x.decimals, locale)}</Td>
                    <Td className="tabular text-right font-semibold">
                      {formatValue(bestOf(vals, x.better), x.unit, x.decimals, locale)}
                    </Td>
                    {hasTargets ? (
                      <Td className="tabular text-right">
                        {targets[x.id]
                          ? `${vals.filter((v) => targetLevel(v, targets[x.id], x.better) === "target").length}/${vals.length}`
                          : "—"}
                      </Td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </Table>
          <p className="text-muted-foreground mt-2 text-xs">{t("ergo.summaryHint")}</p>
        </Card>

        {canCoach ? (
          <Card>
            <CardTitle>{t("common.details")}</CardTitle>
            <SessionDetailsForm id={id} title={session.title} notes={session.notes} testDate={session.test_date} />
          </Card>
        ) : session.notes ? (
          <Card>
            <CardTitle>{t("common.notes")}</CardTitle>
            <p className="text-sm whitespace-pre-line">{session.notes}</p>
          </Card>
        ) : null}

        {canManage ? (
          <div>
            <DeleteSessionButton id={id} />
          </div>
        ) : null}
      </div>
    </>
  );
}
