import { getFormatter, getTranslations } from "next-intl/server";
import { CheckCircle2, ClipboardList, Users, Waves } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { NowPhase, SessionStep } from "@/features/training/domain/session-flow";

/**
 * The session that is about to start, running or just finished, first on the
 * home page with its poolside jobs one tap away.
 */
export async function NowCard({
  session,
  phase,
  canCoach,
}: {
  session: { id: string; starts_at: string; ends_at: string; title: string | null; venue: { name: string } | null };
  phase: NowPhase;
  canCoach: boolean;
}) {
  const [t, format] = await Promise.all([getTranslations(), getFormatter()]);
  const time = (iso: string) => format.dateTime(new Date(iso), "time");
  const link = (step: SessionStep) => `/training/${session.id}?step=${step}`;
  const place = [session.title, session.venue?.name].filter(Boolean).join(" · ");

  return (
    <section
      aria-labelledby="now-title"
      className="border-primary bg-primary/5 mb-6 rounded-lg border-2 p-4"
      data-testid="now-card"
    >
      <p className={cn("text-sm font-medium", phase === "live" ? "text-success" : "text-muted-foreground")}>
        {t(`dashboard.now.${phase}`, { time: time(phase === "soon" ? session.starts_at : session.ends_at) })}
      </p>
      <h2 id="now-title" className="text-lg font-semibold">
        {t("dashboard.now.session")}{" "}
        <span className="tabular">
          {time(session.starts_at)}–{time(session.ends_at)}
        </span>
      </h2>
      {place ? <p className="text-muted-foreground text-sm">{place}</p> : null}
      <div className="mt-3 grid grid-cols-2 gap-2 sm:flex">
        {canCoach && phase === "ended" ? (
          <ButtonLink href={link("finish")} size="lg" className="col-span-2">
            <CheckCircle2 aria-hidden /> {t("dashboard.now.finish")}
          </ButtonLink>
        ) : null}
        {canCoach ? (
          <>
            <ButtonLink
              href={link("attendance")}
              size="lg"
              variant={phase === "ended" ? "secondary" : "default"}
              className={cn("px-3", phase !== "ended" && "max-sm:col-span-2")}
            >
              <Users aria-hidden /> {t("dashboard.now.attendance")}
            </ButtonLink>
            <ButtonLink href={link("swim")} size="lg" variant="secondary" className="px-3">
              <Waves aria-hidden /> {t("dashboard.now.swim")}
            </ButtonLink>
          </>
        ) : null}
        {phase !== "ended" || !canCoach ? (
          <ButtonLink href={link("plan")} size="lg" variant="secondary" className="px-3">
            <ClipboardList aria-hidden /> {t("dashboard.now.plan")}
          </ButtonLink>
        ) : null}
      </div>
    </section>
  );
}
