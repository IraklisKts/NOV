import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { Plus } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Badge, EmptyState, PageHeader } from "@/components/ui/display";
import { getUserContext } from "@/lib/auth/context";
import { getMatches } from "@/features/matches/server/queries";
import { athensToday } from "@/lib/dates";
import { getCompetitionPhases } from "@/features/competitions/server/queries";
import { upcomingPhases } from "@/features/competitions/domain/phases";
import { PhasesCard } from "@/features/competitions/components/phase-list";

export async function generateMetadata() {
  return { title: (await getTranslations("matches"))("title") };
}

type MatchRow = Awaited<ReturnType<typeof getMatches>>[number];

/** Upcoming = not finished and starting at most 3 hours ago (a match in progress stays on top). */
function splitMatches(matches: MatchRow[], now = Date.now()) {
  const upcoming = matches.filter((m) => new Date(m.starts_at).getTime() >= now - 3 * 3600_000 && m.status !== "finished");
  const past = matches.filter((m) => !upcoming.includes(m)).reverse();
  return { upcoming, past };
}

export default async function MatchesPage() {
  const [t, format, ctx] = await Promise.all([getTranslations(), getFormatter(), getUserContext()]);
  const ts = ctx.activeTeamSeason;
  if (!ts) return <EmptyState title={t("dashboard.noTeam")} />;

  const [all, phaseRows] = await Promise.all([getMatches(ts.id), getCompetitionPhases(ts.id)]);
  const { upcoming, past } = splitMatches(all);
  const phases = upcomingPhases(phaseRows, athensToday());
  const matches = [...upcoming, ...past];

  const Row = ({ m }: { m: MatchRow }) => {
    const plan = m.plans?.[0]?.status;
    const result =
      m.own_score != null && m.opponent_score != null ? (
        <Badge
          tone={m.own_score > m.opponent_score ? "success" : m.own_score < m.opponent_score ? "danger" : "neutral"}
          className="tabular"
        >
          {m.own_score} – {m.opponent_score}
        </Badge>
      ) : null;
    return (
      <li>
        <Link
          href={`/matches/${m.id}`}
          className="border-border hover:border-primary flex flex-col gap-1 rounded-md border p-3 sm:flex-row sm:items-center sm:gap-4"
        >
          <span className="tabular text-muted-foreground w-40 shrink-0 text-sm">
            {format.dateTime(new Date(m.starts_at), "dateTime")}
          </span>
          <span className="flex-1 font-medium">
            {m.is_home ? "ΝΟΒ" : (m.opponent?.short_name ?? m.opponent?.club_name)} {t("matches.vs")}{" "}
            {m.is_home ? (m.opponent?.short_name ?? m.opponent?.club_name) : "ΝΟΒ"}
            <span className="text-muted-foreground block text-xs font-normal">
              {m.competition?.name}
              {m.round_label ? ` · ${m.round_label}` : ""}
            </span>
          </span>
          <span className="flex flex-wrap items-center gap-2">
            {result}
            {m.status !== "scheduled" && m.status !== "finished" ? (
              <Badge tone="warning">{t(`matchStatus.${m.status}`)}</Badge>
            ) : null}
            {m.status === "scheduled" ? (
              <Badge tone={plan === "final" ? "success" : plan ? "info" : "neutral"}>
                {plan ? t(`prep.${plan}`) : t("matches.noPlan")}
              </Badge>
            ) : null}
          </span>
        </Link>
      </li>
    );
  };

  return (
    <>
      <PageHeader
        title={t("matches.title")}
        description={`${ts.teamName} · ${ts.seasonName}`}
        actions={
          ts.canManage ? (
            <ButtonLink href="/matches/new">
              <Plus aria-hidden /> {t("matches.new")}
            </ButtonLink>
          ) : null
        }
      />
      <PhasesCard phases={phases} />
      {matches.length === 0 ? <EmptyState title={t("matches.empty")} /> : null}
      {upcoming.length > 0 ? (
        <section className="mb-8">
          <h2 className="text-muted-foreground mb-3 text-sm font-semibold">{t("matches.upcoming")}</h2>
          <ul className="flex flex-col gap-2">
            {upcoming.map((m) => (
              <Row key={m.id} m={m} />
            ))}
          </ul>
        </section>
      ) : null}
      {past.length > 0 ? (
        <section>
          <h2 className="text-muted-foreground mb-3 text-sm font-semibold">{t("matches.past")}</h2>
          <ul className="flex flex-col gap-2">
            {past.map((m) => (
              <Row key={m.id} m={m} />
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
