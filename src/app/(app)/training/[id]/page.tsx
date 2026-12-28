import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { Pencil, Timer } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Badge, Card, CardTitle, PageHeader } from "@/components/ui/display";
import { getUserContext } from "@/lib/auth/context";
import { getSession, getSessionAttendance, getSessionNotes } from "@/features/training/server/queries";
import { AttendanceList } from "@/features/training/components/attendance-list";
import { AddNoteForm, SessionStatusControls } from "@/features/training/components/session-controls";
import { getDrillOptions, getSessionBlocks, getTemplates } from "@/features/training/planner/queries";
import { SessionPlan } from "@/features/training/planner/session-plan";
import { getLinkedPlays, getPlayOptions } from "@/features/tactics/server/links";
import { AttachedPlays } from "@/features/tactics/components/attached-plays";
import { SessionRating } from "@/features/training/components/training-extras";
import { FOCUS_COLORS, type FocusArea } from "@/features/training/domain/load";
import { getSwumSets, getZoneNames } from "@/features/swim/server/queries";
import { SwumSetsEditor } from "@/features/swim/components/swum-sets-editor";

export async function generateMetadata() {
  return { title: (await getTranslations())("training.title") };
}

export default async function SessionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [t, format, ctx, session] = await Promise.all([getTranslations(), getFormatter(), getUserContext(), getSession(id)]);
  if (!session) notFound();

  const access = ctx.teamSeasons.find((ts) => ts.id === session.team_season_id);
  const canCoach = Boolean(access?.canCoach);
  const orgId = access?.organizationId ?? ctx.organizations[0]?.id ?? "";
  const [rows, notes, blocks, drills, templates, swumSets, zoneNames] = await Promise.all([
    getSessionAttendance(session.id, session.team_season_id, session.starts_at),
    getSessionNotes(session.id),
    getSessionBlocks(session.id),
    canCoach ? getDrillOptions(orgId) : Promise.resolve([]),
    canCoach ? getTemplates(orgId) : Promise.resolve([]),
    getSwumSets(session.id),
    getZoneNames(orgId, ctx.locale),
  ]);
  const [linkedPlays, playOptions] = await Promise.all([
    getLinkedPlays({ kind: "session", id: session.id }),
    canCoach ? getPlayOptions(orgId) : Promise.resolve([]),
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
            {blocks.length > 0 && session.status !== "cancelled" ? (
              <ButtonLink href={`/training/${session.id}/run`} size="sm">
                <Timer aria-hidden /> {t("run.open")}
              </ButtonLink>
            ) : null}
            {canCoach ? (
              <ButtonLink href={`/training/${session.id}/edit`} variant="secondary" size="sm">
                <Pencil aria-hidden /> {t("common.edit")}
              </ButtonLink>
            ) : null}
          </>
        }
      />

      {session.focus.length > 0 || session.intensity ? (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          {session.focus.map((f) => (
            <span key={f} className="border-border inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs">
              <span className="inline-block size-2 rounded-full" style={{ background: FOCUS_COLORS[f as FocusArea] }} />
              {t(`training.focus.${f}` as "training.focus.swimming")}
            </span>
          ))}
          {session.intensity ? (
            <span className="text-muted-foreground text-xs">
              {t("training.intensity")}: <strong className="tabular">{session.intensity}</strong>
            </span>
          ) : null}
        </div>
      ) : null}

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
        <CardTitle>{t("planner.title")}</CardTitle>
        <SessionPlan
          sessionId={session.id}
          initialBlocks={blocks}
          drills={drills}
          templates={templates.map((tp) => ({ id: tp.id, name: tp.name }))}
          canEdit={canCoach && session.status !== "cancelled"}
          sessionMinutes={Math.round((end.getTime() - start.getTime()) / 60000)}
        />
      </Card>

      {canCoach || swumSets.length > 0 ? (
        <Card id="swim" className="mb-6 scroll-mt-20">
          <CardTitle>{t("swim.cardTitle")}</CardTitle>
          <SwumSetsEditor
            sessionId={session.id}
            initialSets={swumSets}
            zoneNames={zoneNames}
            canEdit={canCoach && session.status !== "cancelled"}
            planned={start > new Date()}
          />
        </Card>
      ) : null}

      <Card className="mb-6">
        <CardTitle>{t("attachedPlays.title")}</CardTitle>
        <AttachedPlays
          target={{ kind: "session", id: session.id }}
          linked={linkedPlays}
          options={playOptions}
          canEdit={canCoach && session.status !== "cancelled"}
        />
      </Card>

      <Card className="mb-6">
        <CardTitle>{t("training.attendance")}</CardTitle>
        <AttendanceList
          sessionId={session.id}
          canEdit={canCoach && session.status !== "cancelled"}
          rpeEnabled={new Date(session.starts_at) <= new Date()}
          rows={rows.map((r) => ({ athleteId: r.athleteId, name: r.name, position: r.position, cap: r.cap, record: r.record }))}
        />
      </Card>

      {session.status !== "cancelled" && new Date(session.starts_at) <= new Date() ? (
        <Card className="mb-6">
          <CardTitle>{t("training.rating")}</CardTitle>
          <SessionRating sessionId={session.id} rating={session.rating} canEdit={canCoach} />
          <p className="text-muted-foreground mt-2 text-xs">{t("training.ratingHint")}</p>
        </Card>
      ) : null}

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
