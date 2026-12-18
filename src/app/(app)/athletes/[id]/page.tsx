import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { Alert, Badge, Card, CardTitle, PageHeader, StatCard, Table, Td, Th } from "@/components/ui/display";
import { getUserContext, isOrgAdmin } from "@/lib/auth/context";
import { ageOn } from "@/lib/dates";
import { getAthlete, getAthleteAttendanceSummary, getAthleteHistory } from "@/features/athletes/server/queries";
import { AthleteForm } from "@/features/athletes/components/athlete-form";
import { ArchiveButton, AssignToTeam, EndAssignmentButton } from "@/features/athletes/components/athlete-actions";
import { MoveAssignment } from "@/features/athletes/components/team-moves";
import { attendanceRate } from "@/features/training/domain/attendance";
import { getAthleteResults, getTargets, getTeamAgeGroup } from "@/features/ergometrics/server/queries";
import { bestOf, formatValue, improvement, targetLevel } from "@/features/ergometrics/domain/values";
import { LEVEL_TINT, LevelLegend } from "@/features/ergometrics/components/level-legend";
import { cn } from "@/lib/utils";

export async function generateMetadata() {
  return { title: (await getTranslations())("athletes.title") };
}

export default async function AthletePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const [t, format, ctx, athlete, locale] = await Promise.all([
    getTranslations(),
    getFormatter(),
    getUserContext(),
    getAthlete(id),
    getLocale(),
  ]);
  if (!athlete) notFound();

  const [history, attendance, ergo] = await Promise.all([
    getAthleteHistory(id),
    getAthleteAttendanceSummary(id),
    getAthleteResults(id),
  ]);
  const ergoByTest = [...new Map(ergo.map((r) => [r.test.id, r.test])).values()]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((test) => {
      const list = ergo.filter((r) => r.test.id === test.id);
      const latest = list[list.length - 1];
      const prev = list[list.length - 2];
      return {
        test,
        latest,
        best: bestOf(
          list.map((r) => r.value),
          test.better,
        ),
        delta: prev ? improvement(latest.value, prev.value, test.better, test.decimals) : null,
      };
    });

  const admin = isOrgAdmin(ctx, athlete.organization_id);
  const currentAssignments = history.filter((h) => !h.ends_on);
  const canEdit = admin || currentAssignments.some((h) => ctx.teamSeasons.find((ts) => ts.id === h.team_season?.id)?.canManage);
  const rate = attendanceRate(attendance);
  // Athletes have no gender field (data minimisation): offer only teams that match the
  // gender of the teams she is on now (mixed teams match both).
  const currentGenders = currentAssignments.flatMap((h) => {
    const g = ctx.teamSeasons.find((ts) => ts.id === h.team_season?.id)?.teamGender;
    return g ? [g] : [];
  });
  const genderFits = (g: string) =>
    currentGenders.length === 0 || g === "mixed" || currentGenders.some((c) => c === "mixed" || c === g);
  const assignable = athlete.archived_at
    ? []
    : ctx.teamSeasons
        .filter(
          (ts) =>
            ts.canManage &&
            ts.seasonStatus !== "archived" &&
            ts.organizationId === athlete.organization_id &&
            genderFits(ts.teamGender) &&
            !currentAssignments.some((h) => h.team_season?.id === ts.id),
        )
        .map((ts) => ({ id: ts.id, label: `${ts.teamName} · ${ts.seasonName}` }));
  // Targets of the athlete's current team (the active one if she is on it).
  const ergoTeam =
    currentAssignments.find((h) => h.team_season?.id === ctx.activeTeamSeason?.id)?.team_season?.id ??
    currentAssignments[0]?.team_season?.id;
  const targets = ergoTeam && ergoByTest.length ? await getTargets((await getTeamAgeGroup(ergoTeam))?.id) : {};
  const hasTargets = ergoByTest.some((x) => targets[x.test.id]);

  return (
    <>
      <PageHeader
        title={`${athlete.first_name} ${athlete.last_name}`}
        description={`${t(`positions.${athlete.position}`)} · ${t("athletes.age")}: ${ageOn(athlete.date_of_birth)}`}
        actions={athlete.archived_at ? <Badge tone="neutral">{t("athletes.archived")}</Badge> : null}
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label={t("athletes.attendance")}
          value={rate.rate == null ? t("common.none") : format.number(rate.rate, { style: "percent" })}
          hint={rate.rate == null ? undefined : `${rate.attended}/${rate.total}`}
        />
        <StatCard label={t("athletes.status")} value={t(`athleteStatus.${athlete.status}`)} />
        <StatCard label={t("athletes.capNumber")} value={athlete.default_cap_number ?? t("common.none")} />
      </div>

      <Card className="mt-6">
        <CardTitle>{t("athletes.profile")}</CardTitle>
        {canEdit && !athlete.archived_at ? (
          <AthleteForm
            mode="edit"
            athleteId={athlete.id}
            defaultValues={{
              first_name: athlete.first_name,
              last_name: athlete.last_name,
              date_of_birth: athlete.date_of_birth,
              position: athlete.position,
              default_cap_number: athlete.default_cap_number,
              status: athlete.status,
            }}
          />
        ) : (
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">{t("athletes.dateOfBirth")}</dt>
              <dd>{format.dateTime(new Date(athlete.date_of_birth), "short")}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{t("athletes.position")}</dt>
              <dd>{t(`positions.${athlete.position}`)}</dd>
            </div>
          </dl>
        )}
      </Card>

      <Card className="mt-6">
        <CardTitle>{t("athletes.history")}</CardTitle>
        <Table>
          <thead>
            <tr>
              <Th>{t("nav.team")}</Th>
              <Th>{t("admin.seasons")}</Th>
              <Th>{t("athletes.rosterRole")}</Th>
              <Th>{t("common.from")}</Th>
              <Th>{t("common.to")}</Th>
              <Th />
            </tr>
          </thead>
          <tbody>
            {history.map((h) => {
              const manage = ctx.teamSeasons.find((ts) => ts.id === h.team_season?.id)?.canManage;
              return (
                <tr key={h.id}>
                  <Td>{h.team_season?.team?.name}</Td>
                  <Td>{h.team_season?.season?.name}</Td>
                  <Td>{t(`rosterRole.${h.roster_role}`)}</Td>
                  <Td className="tabular">{format.dateTime(new Date(h.starts_on), "short")}</Td>
                  <Td className="tabular">
                    {h.ends_on ? (
                      format.dateTime(new Date(h.ends_on), "short")
                    ) : (
                      <Badge tone="success">{t("athletes.current")}</Badge>
                    )}
                  </Td>
                  <Td className="text-right">
                    {!h.ends_on && manage ? (
                      <span className="inline-flex flex-wrap items-start justify-end gap-2">
                        <MoveAssignment assignmentId={h.id} targets={assignable} />
                        <EndAssignmentButton assignmentId={h.id} />
                      </span>
                    ) : null}
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </Table>
        {assignable.length > 0 ? (
          <div className="mt-4 border-t pt-4">
            <p className="mb-1 text-sm font-medium">{t("athletes.assignTitle")}</p>
            <p className="text-muted-foreground mb-2 text-xs">{t("athletes.assignHelp")}</p>
            <AssignToTeam athleteId={athlete.id} teams={assignable} />
          </div>
        ) : null}
      </Card>

      <Card className="mt-6">
        <CardTitle>{t("ergo.athleteCard")}</CardTitle>
        {ergoByTest.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t("ergo.athleteEmpty")}</p>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>{t("ergo.test")}</Th>
                <Th className="text-right">{t("ergo.latest")}</Th>
                <Th className="text-right">{t("ergo.vsPrevious")}</Th>
                <Th className="text-right">{t("ergo.best")}</Th>
                <Th>{t("ergo.lastTested")}</Th>
              </tr>
            </thead>
            <tbody>
              {ergoByTest.map(({ test, latest, best, delta }) => (
                <tr key={test.id}>
                  <Td>{locale === "en" ? test.name_en : test.name_el}</Td>
                  <Td
                    className={cn(
                      "tabular text-right",
                      targets[test.id] && LEVEL_TINT[targetLevel(latest.value, targets[test.id], test.better)!],
                    )}
                  >
                    {formatValue(latest.value, test.unit, test.decimals, locale)}
                  </Td>
                  <Td
                    className={
                      delta == null || delta === 0
                        ? "tabular text-right"
                        : delta > 0
                          ? "tabular text-success text-right"
                          : "tabular text-danger text-right"
                    }
                  >
                    {delta == null
                      ? "—"
                      : `${delta > 0 ? "▲" : delta < 0 ? "▼" : ""} ${formatValue(Math.abs(delta), test.unit, test.decimals, locale)}`}
                  </Td>
                  <Td className="tabular text-right font-semibold">{formatValue(best, test.unit, test.decimals, locale)}</Td>
                  <Td className="tabular">
                    <Link href={`/ergometrics/${latest.session_id}`} className="hover:underline">
                      {format.dateTime(new Date(`${latest.test_date}T12:00:00Z`), { dateStyle: "medium" })}
                    </Link>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
        {hasTargets ? <LevelLegend className="mt-3" /> : null}
      </Card>

      {admin ? (
        <Card className="mt-6">
          <CardTitle>{t("athletes.archive")}</CardTitle>
          <div className="flex flex-col gap-3">
            <Alert tone="info">{t("athletes.archiveConfirm")}</Alert>
            <div>
              <ArchiveButton athleteId={athlete.id} archived={Boolean(athlete.archived_at)} />
            </div>
          </div>
        </Card>
      ) : null}
    </>
  );
}
