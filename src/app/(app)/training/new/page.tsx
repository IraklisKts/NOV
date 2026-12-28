import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Alert, PageHeader } from "@/components/ui/display";
import { getUserContext } from "@/lib/auth/context";
import { cn } from "@/lib/utils";
import { getSessionDefaults, getVenues } from "@/features/training/server/queries";
import { athensToday } from "@/lib/dates";
import { SeriesForm, SessionForm } from "@/features/training/components/session-form";

export async function generateMetadata() {
  return { title: (await getTranslations())("training.new") };
}

export default async function NewTrainingPage({ searchParams }: { searchParams: Promise<{ mode?: string; date?: string }> }) {
  const [t, ctx, { mode, date: asked }] = await Promise.all([getTranslations(), getUserContext(), searchParams]);
  const ts = ctx.activeTeamSeason;
  if (!ts?.canCoach) return <Alert tone="warning">{t("errors.forbidden")}</Alert>;

  // The day tapped in the schedule, otherwise today
  const date = asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) ? asked : athensToday();
  const [venues, defaults] = await Promise.all([getVenues(ts.organizationId), getSessionDefaults(ts.id, date)]);
  const isSeries = mode === "series";

  return (
    <>
      <PageHeader title={t("training.new")} description={`${ts.teamName} · ${ts.seasonName}`} />
      <div className="border-border mb-6 inline-flex rounded-md border p-1" role="tablist">
        {[
          { href: `/training/new?date=${date}`, label: t("training.single"), active: !isSeries },
          { href: `/training/new?mode=series&date=${date}`, label: t("training.series"), active: isSeries },
        ].map((tab) => (
          <Link
            key={tab.href}
            href={tab.href}
            role="tab"
            aria-selected={tab.active}
            className={cn(
              "rounded px-4 py-2 text-sm max-lg:py-2.5",
              tab.active ? "bg-primary text-primary-foreground" : "hover:bg-surface",
            )}
          >
            {tab.label}
          </Link>
        ))}
      </div>
      {isSeries ? (
        <SeriesForm venues={venues} startsOn={date} defaults={defaults} />
      ) : (
        <SessionForm venues={venues} defaultValues={{ date, ...defaults }} />
      )}
    </>
  );
}
