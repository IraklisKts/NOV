import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { ArrowLeft } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { getMatch, getMatchPlans } from "@/features/matches/server/queries";
import { getLinkedPlays } from "@/features/tactics/server/links";
import { TacticPreview } from "@/features/tactics/components/tactic-preview";
import { PrintButton } from "@/features/matches/components/print-button";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata() {
  return { title: (await getTranslations("sheet"))("title") };
}

/** Print-friendly match sheet for one plan version (A4). */
export default async function MatchSheetPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ plan?: string }>;
}) {
  const { id } = await params;
  const { plan: planId } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [t, format, match, plans] = await Promise.all([getTranslations(), getFormatter(), getMatch(id), getMatchPlans(id)]);
  if (!match || !match.competition) notFound();
  const plan = plans.find((p) => p.id === planId) ?? plans.find((p) => p.status === "final") ?? plans[plans.length - 1];
  if (!plan) notFound();

  const supabase = await createClient();
  const ids = (plan.players ?? []).map((p) => p.athlete_id);
  const [{ data: athletes }, plays] = await Promise.all([
    supabase
      .from("athletes")
      .select("id, first_name, last_name, position, date_of_birth")
      .in("id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]),
    getLinkedPlays({ kind: "plan", id: plan.id }),
  ]);
  const byId = new Map((athletes ?? []).map((a) => [a.id, a]));
  const rows = (plan.players ?? [])
    .map((p) => ({ ...p, athlete: byId.get(p.athlete_id) }))
    .filter((p) => p.athlete)
    .sort((a, b) => Number(b.is_starter) - Number(a.is_starter) || (a.cap_number ?? 99) - (b.cap_number ?? 99));
  const c = match.competition;
  const opp = match.opponent?.team_name ? `${match.opponent.club_name} — ${match.opponent.team_name}` : match.opponent?.club_name;
  const versionLabel = plan.name ? plan.name : t("prep.version", { n: plan.version_no });

  return (
    <article className="mx-auto max-w-4xl text-sm print:max-w-none print:text-[11pt]">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <ButtonLink href={`/matches/${id}/prepare?plan=${plan.id}`} variant="ghost" size="sm">
          <ArrowLeft aria-hidden /> {t("common.back")}
        </ButtonLink>
        <PrintButton label={t("sheet.print")} />
      </div>

      <header className="border-border mb-4 border-b pb-3">
        <p className="text-muted-foreground text-xs">{t("app.name")}</p>
        <h1 className="text-xl font-semibold">
          {t("sheet.title")}: {t("matches.vs")} {opp}
        </h1>
        <p>
          {format.dateTime(new Date(match.starts_at), "long")} · {format.dateTime(new Date(match.starts_at), "time")} ·{" "}
          {match.is_home ? t("matches.home") : t("matches.away")}
          {match.venue?.name ? ` · ${match.venue.name}` : match.venue_text ? ` · ${match.venue_text}` : ""}
        </p>
        <p className="text-muted-foreground">
          {c.name}
          {match.round_label ? ` · ${match.round_label}` : ""} · {versionLabel} ·{" "}
          {plan.status === "final" ? t("prep.final") : t("prep.draft")}
        </p>
      </header>

      <table className="mb-5 w-full border-collapse text-left">
        <thead>
          <tr className="border-b-2 border-current">
            <th className="w-14 py-1">{t("prep.cap")}</th>
            <th className="py-1">{t("common.name")}</th>
            <th className="py-1">{t("athletes.position")}</th>
            <th className="py-1">{t("sheet.role")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.athlete_id} className="border-border break-inside-avoid border-b">
              <td className="tabular py-1 text-base font-semibold">
                {r.cap_number ?? "–"}
                {r.is_goalkeeper ? <span className="text-danger ml-1 text-xs">{t("prep.goalkeeper")}</span> : null}
              </td>
              <td className="py-1">
                {r.athlete!.last_name} {r.athlete!.first_name}
              </td>
              <td className="py-1">{t(`positions.${r.athlete!.position}`)}</td>
              <td className="py-1">{r.is_starter ? t("prep.starter") : t("sheet.substitute")}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-muted-foreground mb-5 text-xs">
        {t("prep.rulesSummary", {
          min: c.roster_min,
          max: c.roster_max,
          field: c.field_players,
          capMin: c.cap_number_min,
          capMax: c.cap_number_max,
          gkCaps: c.goalkeeper_caps.join(", ") || "—",
        })}
      </p>

      <div className="mb-5 grid gap-4 sm:grid-cols-2 print:grid-cols-2">
        <section className="break-inside-avoid">
          <h2 className="mb-1 font-semibold">{t("prep.opponentInfo")}</h2>
          <p className="whitespace-pre-line">{plan.opponent_notes || "—"}</p>
        </section>
        <section className="break-inside-avoid">
          <h2 className="mb-1 font-semibold">{t("prep.preMatchNotes")}</h2>
          <p className="whitespace-pre-line">{plan.pre_match_notes || "—"}</p>
        </section>
      </div>

      {plays.length > 0 ? (
        <section>
          <h2 className="mb-2 font-semibold">{t("attachedPlays.title")}</h2>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 print:grid-cols-3">
            {plays.map((p) => (
              <li key={p.linkId} className="break-inside-avoid">
                <TacticPreview frames={p.frames.slice(0, 1)} length={p.length} label={p.name} />
                <p className="mt-1 text-xs font-medium">{p.name}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </article>
  );
}
