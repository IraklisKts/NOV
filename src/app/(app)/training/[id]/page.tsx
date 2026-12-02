import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { Pencil } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Badge, Card, CardTitle, PageHeader } from "@/components/ui/display";
import { getUserContext } from "@/lib/auth/context";
import { getSession, getSessionAttendance, getSessionNotes } from "@/features/training/server/queries";
import { AttendanceList } from "@/features/training/components/attendance-list";
import { AddNoteForm, SessionStatusControls } from "@/features/training/components/session-controls";

export default async function SessionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [t, format, ctx, session] = await Promise.all([getTranslations(), getFormatter(), getUserContext(), getSession(id)]);
  if (!session) notFound();

  const access = ctx.teamSeasons.find((ts) => ts.id === session.team_season_id);
  const canCoach = Boolean(access?.canCoach);
  const [rows, notes] = await Promise.all([
    getSessionAttendance(session.id, session.team_season_id, session.starts_at),
    getSessionNotes(session.id),
  ]);

  const start = new Date(session.starts_at);
  const end = new Date(session.ends_at);

  return (
    <>
      <PageHeader
        title={session.title ?? t("training.title")}
        description={
          <>
            {format.dateTime(start, "long")} ·{" "}
            <span className="tabular">
              {format.dateTime(start, "time")}–{format.dateTime(end, "time")}
            </span>
            {session.venue?.name ? ` · ${session.venue.name}` : ""}
            {access ? ` · ${access.teamName}` : ""}
          </>
        }
        actions={
          <>
            <Badge tone={session.status === "completed" ? "success" : session.status === "cancelled" ? "neutral" : "primary"}>
              {t(`sessionStatus.${session.status}`)}
            </Badge>
            {session.series_id ? <Badge>{t("training.seriesBadge")}</Badge> : null}
            {canCoach ? (
              <ButtonLink href={`/training/${session.id}/edit`} variant="secondary" size="sm">
                <Pencil aria-hidden /> {t("common.edit")}
              </ButtonLink>
            ) : null}
          </>
        }
      />

      {session.objectives || session.description ? (
        <Card className="mb-6">
          {session.objectives ? (
            <>
              <CardTitle>{t("training.objectives")}</CardTitle>
              <p className="text-sm whitespace-pre-line">{session.objectives}</p>
            </>
          ) : null}
          {session.description ? (
            <>
              <CardTitle className="mt-4">{t("training.description")}</CardTitle>
              <p className="text-sm whitespace-pre-line">{session.description}</p>
            </>
          ) : null}
        </Card>
      ) : null}

      {canCoach ? (
        <div className="mb-6">
          <SessionStatusControls sessionId={session.id} status={session.status} inSeries={Boolean(session.series_id)} />
        </div>
      ) : null}

      <Card className="mb-6">
        <CardTitle>{t("training.attendance")}</CardTitle>
        <AttendanceList
          sessionId={session.id}
          canEdit={canCoach && session.status !== "cancelled"}
          rows={rows.map((r) => ({ athleteId: r.athleteId, name: r.name, position: r.position, cap: r.cap, record: r.record }))}
        />
      </Card>

      <Card>
        <CardTitle>{t("training.sessionNotes")}</CardTitle>
        {notes.length === 0 ? <p className="text-muted-foreground mb-3 text-sm">{t("training.noNotes")}</p> : null}
        <ul className="mb-4 flex flex-col gap-3">
          {notes.map((n) => (
            <li key={n.id} className="bg-surface rounded-md p-3 text-sm">
              <p className="whitespace-pre-line">{n.body}</p>
              <p className="text-muted-foreground mt-1 text-xs">
                {n.author?.full_name} · {format.dateTime(new Date(n.created_at), "dateTime")}
              </p>
            </li>
          ))}
        </ul>
        {canCoach ? <AddNoteForm sessionId={session.id} /> : null}
      </Card>
    </>
  );
}
