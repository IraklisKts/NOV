import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Alert, PageHeader } from "@/components/ui/display";
import { getUserContext } from "@/lib/auth/context";
import { cn } from "@/lib/utils";
import { getVenues } from "@/features/training/server/queries";
import { SeriesForm, SessionForm } from "@/features/training/components/session-form";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata() {
  return { title: (await getTranslations())("training.new") };
}

export default async function NewTrainingPage({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  const [t, ctx, { mode }] = await Promise.all([getTranslations(), getUserContext(), searchParams]);
  const ts = ctx.activeTeamSeason;
  if (!ts?.canCoach) return <Alert tone="warning">{t("errors.forbidden")}</Alert>;

  const supabase = await createClient();
  const [venues, { data: tsRow }] = await Promise.all([
    getVenues(ts.organizationId),
    supabase.from("team_seasons").select("default_venue_id").eq("id", ts.id).single(),
  ]);
  const defaultVenueId = tsRow?.default_venue_id ?? null;
  const isSeries = mode === "series";

  return (
    <>
      <PageHeader title={t("training.new")} description={`${ts.teamName} · ${ts.seasonName}`} />
      <div className="border-border mb-6 inline-flex rounded-md border p-1" role="tablist">
        {[
          { href: "/training/new", label: t("training.single"), active: !isSeries },
          { href: "/training/new?mode=series", label: t("training.series"), active: isSeries },
        ].map((tab) => (
          <Link
            key={tab.href}
            href={tab.href}
            role="tab"
            aria-selected={tab.active}
            className={cn("rounded px-4 py-2 text-sm", tab.active ? "bg-primary text-primary-foreground" : "hover:bg-surface")}
          >
            {tab.label}
          </Link>
        ))}
      </div>
      {isSeries ? (
        <SeriesForm venues={venues} defaultVenueId={defaultVenueId} />
      ) : (
        <SessionForm venues={venues} defaultVenueId={defaultVenueId} />
      )}
    </>
  );
}
