import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Alert, PageHeader } from "@/components/ui/display";
import { getUserContext } from "@/lib/auth/context";
import { isoToAthens } from "@/lib/dates";
import { getSession, getVenues } from "@/features/training/server/queries";
import { SessionForm } from "@/features/training/components/session-form";
import type { FocusArea } from "@/features/training/domain/load";

export async function generateMetadata() {
  return { title: (await getTranslations())("training.title") };
}

export default async function EditSessionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [t, ctx, session] = await Promise.all([getTranslations(), getUserContext(), getSession(id)]);
  if (!session) notFound();
  const access = ctx.teamSeasons.find((ts) => ts.id === session.team_season_id);
  if (!access?.canCoach) return <Alert tone="warning">{t("errors.forbidden")}</Alert>;

  const venues = await getVenues(access.organizationId);
  const start = isoToAthens(session.starts_at);
  const end = isoToAthens(session.ends_at);

  return (
    <>
      <PageHeader title={t("common.edit")} description={session.title ?? t("training.title")} />
      <SessionForm
        venues={venues}
        defaultVenueId={session.venue_id}
        sessionId={session.id}
        defaultValues={{
          date: start.date,
          start_time: start.time,
          end_time: end.time,
          venue_id: session.venue_id,
          title: session.title ?? "",
          objectives: session.objectives ?? "",
          description: session.description ?? "",
          intensity: session.intensity,
          focus: (session.focus ?? []) as FocusArea[],
        }}
      />
    </>
  );
}
