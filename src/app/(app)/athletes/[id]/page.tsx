import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { Alert, Badge, Card, CardTitle, PageHeader, StatCard, Table, Td, Th } from "@/components/ui/display";
import { getUserContext, isOrgAdmin } from "@/lib/auth/context";
import { ageOn } from "@/lib/dates";
import { getAthlete, getAthleteAttendanceSummary, getAthleteHistory } from "@/features/athletes/server/queries";
import { AthleteForm } from "@/features/athletes/components/athlete-form";
import { ArchiveButton, EndAssignmentButton } from "@/features/athletes/components/athlete-actions";
import { attendanceRate } from "@/features/training/domain/attendance";

export default async function AthletePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const [t, format, ctx, athlete] = await Promise.all([getTranslations(), getFormatter(), getUserContext(), getAthlete(id)]);
  if (!athlete) notFound();

  const [history, attendance] = await Promise.all([getAthleteHistory(id), getAthleteAttendanceSummary(id)]);

  const admin = isOrgAdmin(ctx, athlete.organization_id);
  const currentAssignments = history.filter((h) => !h.ends_on);
  const canEdit = admin || currentAssignments.some((h) => ctx.teamSeasons.find((ts) => ts.id === h.team_season?.id)?.canManage);
  const rate = attendanceRate(attendance);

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
                  <Td className="text-right">{!h.ends_on && manage ? <EndAssignmentButton assignmentId={h.id} /> : null}</Td>
                </tr>
              );
            })}
          </tbody>
        </Table>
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
