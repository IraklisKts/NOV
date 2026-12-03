import { notFound } from "next/navigation";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { ArrowLeft } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { getErgoSession, getPriorResults, getRosterOn, getTargets, getTeamAgeGroup } from "@/features/ergometrics/server/queries";
import { formatValue } from "@/features/ergometrics/domain/values";
import { PrintButton } from "@/features/matches/components/print-button";

export async function generateMetadata() {
  return { title: (await getTranslations("ergo.sheet"))("title") };
}

/** Blank A4 recording sheet for the pool deck: athletes × tests, previous value in small type. */
export default async function ErgoSheetPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [t, format, locale, session] = await Promise.all([getTranslations(), getFormatter(), getLocale(), getErgoSession(id)]);
  if (!session) notFound();
  const [roster, ageGroup] = await Promise.all([
    getRosterOn(session.team_season_id, session.test_date),
    getTeamAgeGroup(session.team_season_id),
  ]);
  const [{ previous }, targets] = await Promise.all([
    getPriorResults(
      roster.map((a) => a.id),
      session.tests,
      session.test_date,
    ),
    getTargets(ageGroup?.id),
  ]);
  const name = (x: { name_el: string; name_en: string }) => (locale === "en" ? x.name_en : x.name_el);
  const date = format.dateTime(new Date(`${session.test_date}T12:00:00Z`), { dateStyle: "full" });
  // Two blank rows for late additions to the roster.
  const rows = [...roster, null, null];

  return (
    <article className="mx-auto max-w-5xl text-sm print:max-w-none print:text-[10pt]">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <ButtonLink href={`/ergometrics/${id}`} variant="ghost" size="sm">
          <ArrowLeft aria-hidden /> {t("common.back")}
        </ButtonLink>
        <p className="text-muted-foreground text-xs">{t("ergo.sheet.hint")}</p>
        <PrintButton label={t("ergo.sheet.print")} />
      </div>

      <header className="border-border mb-4 border-b pb-3">
        <p className="text-muted-foreground text-xs">{t("app.name")}</p>
        <h1 className="text-xl font-semibold">
          {t("ergo.sheet.title")}
          {session.title ? `: ${session.title}` : ""}
        </h1>
        <p>{date}</p>
      </header>

      <table className="w-full border-collapse text-left" data-testid="ergo-sheet">
        <thead>
          <tr className="border-b-2 border-current align-bottom">
            <th className="w-10 py-1">#</th>
            <th className="py-1">{t("ergo.athlete")}</th>
            {session.tests.map((x) => (
              <th key={x.id} className="border-border border-l px-2 py-1 text-center">
                <span className="block leading-tight">{name(x)}</span>
                <span className="text-muted-foreground block text-[10px] font-normal">
                  {t(`ergo.unit.${x.unit}`)}
                  {targets[x.id]
                    ? ` · ${t("ergo.targetShort")} ${formatValue(targets[x.id].target, x.unit, x.decimals, locale)}`
                    : ""}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((a, i) => (
            <tr key={a?.id ?? `blank-${i}`} className="border-border h-10 break-inside-avoid border-b">
              <td className="tabular py-1">{a?.cap ?? ""}</td>
              <td className="py-1">{a?.name ?? ""}</td>
              {session.tests.map((x) => {
                const prev = a ? previous[`${a.id}:${x.id}`] : undefined;
                return (
                  <td key={x.id} className="border-border min-w-20 border-l px-2 py-1 align-top">
                    {prev != null ? (
                      <span className="text-muted-foreground tabular text-[10px]">
                        {formatValue(prev, x.unit, x.decimals, locale)}
                      </span>
                    ) : null}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>

      <section className="mt-6 break-inside-avoid">
        <h2 className="mb-1 font-semibold">{t("ergo.sheet.notes")}</h2>
        <div className="border-border h-24 rounded-md border" />
      </section>
    </article>
  );
}
