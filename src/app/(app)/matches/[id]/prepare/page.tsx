import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/ui/display";
import { getUserContext } from "@/lib/auth/context";
import { isoToAthens } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import { getMatch, getMatchPlan } from "@/features/matches/server/queries";
import { MatchPrepEditor, type AvailableAthlete } from "@/features/matches/components/match-prep-editor";

export async function generateMetadata() {
  return { title: (await getTranslations("prep"))("title") };
}

export default async function PreparePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [t, format, ctx, match] = await Promise.all([getTranslations(), getFormatter(), getUserContext(), getMatch(id)]);
  if (!match || !match.competition) notFound();

  const access = ctx.teamSeasons.find((ts) => ts.id === match.team_season_id);
  const matchDate = isoToAthens(match.starts_at).date;
  const supabase = await createClient();
  const [plan, { data: roster }] = await Promise.all([
    getMatchPlan(id),
    supabase
      .from("athlete_team_assignments")
      .select(
        "cap_number, athlete:athletes(id, first_name, last_name, position, date_of_birth, status, default_cap_number, archived_at)",
      )
      .eq("team_season_id", match.team_season_id)
      .lte("starts_on", matchDate)
      .or(`ends_on.is.null,ends_on.gte.${matchDate}`),
  ]);

  const available: AvailableAthlete[] = (roster ?? [])
    .filter((r) => r.athlete && !r.athlete.archived_at)
    .map((r) => ({
      athleteId: r.athlete!.id,
      name: `${r.athlete!.last_name} ${r.athlete!.first_name}`,
      position: r.athlete!.position,
      dateOfBirth: r.athlete!.date_of_birth,
      status: r.athlete!.status,
      defaultCap: r.cap_number ?? r.athlete!.default_cap_number,
    }))
    .sort((a, b) => (a.defaultCap ?? 99) - (b.defaultCap ?? 99) || a.name.localeCompare(b.name, "el"));

  const c = match.competition;
  const opp = match.opponent?.team_name ? `${match.opponent.club_name} — ${match.opponent.team_name}` : match.opponent?.club_name;

  return (
    <>
      <PageHeader
        title={`${t("prep.title")}: ${t("matches.vs")} ${opp ?? ""}`}
        description={
          <>
            {format.dateTime(new Date(match.starts_at), "dateTime")} · {c.name} ·{" "}
            {t("prep.rulesSummary", {
              min: c.roster_min,
              max: c.roster_max,
              field: c.field_players,
              capMin: c.cap_number_min,
              capMax: c.cap_number_max,
              gkCaps: c.goalkeeper_caps.join(", ") || "—",
            })}
          </>
        }
      />
      <MatchPrepEditor
        key={`${plan?.id ?? "new"}-${plan?.status ?? "none"}`}
        matchId={id}
        planId={plan?.id ?? null}
        planStatus={plan?.status ?? null}
        rules={{
          roster_min: c.roster_min,
          roster_max: c.roster_max,
          field_players: c.field_players,
          cap_number_min: c.cap_number_min,
          cap_number_max: c.cap_number_max,
          goalkeeper_caps: c.goalkeeper_caps,
          birth_year_from: c.birth_year_from,
          birth_year_to: c.birth_year_to,
        }}
        available={available}
        initialPlayers={(plan?.players ?? []).map((p) => ({
          athleteId: p.athlete_id,
          capNumber: p.cap_number,
          isStarter: p.is_starter,
          isGoalkeeper: p.is_goalkeeper,
        }))}
        initialPreMatchNotes={plan?.pre_match_notes ?? ""}
        initialOpponentNotes={plan?.opponent_notes ?? match.opponent?.notes ?? ""}
        canEdit={Boolean(access?.canCoach)}
        canFinalize={Boolean(access?.canManage)}
      />
    </>
  );
}
