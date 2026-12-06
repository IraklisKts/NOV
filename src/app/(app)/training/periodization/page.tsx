import Link from "next/link";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { Badge, Card, CardTitle, EmptyState, PageHeader, Table, Td, Th } from "@/components/ui/display";
import { getUserContext } from "@/lib/auth/context";
import { athensToday } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { TrainingTabs } from "@/features/training/components/training-tabs";
import { getRoster } from "@/features/athletes/server/queries";
import { addDays, mondayOf, overlaps } from "@/features/periodization/domain/dates";
import { formatZonePace, zonePace } from "@/features/periodization/domain/zones";
import { getLatestCss, getPeriodization, tracksOf } from "@/features/periodization/server/queries";
import { DeleteTargetButton, GeneratePlanButton, TargetForm } from "@/features/periodization/components/targets";
import { GroupsEditor } from "@/features/periodization/components/groups";
import { Legend, LoadMeter, PhaseBadge, ZONE_COLORS, ZoneBar } from "@/features/periodization/components/display";

export async function generateMetadata() {
  return { title: (await getTranslations("periodization"))("title") };
}

export default async function PeriodizationPage({ searchParams }: { searchParams: Promise<{ past?: string }> }) {
  const [t, format, locale, ctx, sp] = await Promise.all([
    getTranslations(),
    getFormatter(),
    getLocale(),
    getUserContext(),
    searchParams,
  ]);
  const ts = ctx.activeTeamSeason;
  if (!ts) return <EmptyState title={t("dashboard.noTeam")} />;
  const [p, roster, css] = await Promise.all([getPeriodization(ts.id), getRoster(ts.id), getLatestCss(ts.id)]);
  if (!p) return <EmptyState title={t("errors.notFoundTitle")} />;

  const tracks = tracksOf(p, locale);
  const trackOf = (id: string | null) => id ?? p.ownAgeGroupId;
  const agName = (id: string) => {
    const g = p.ageGroups.find((x) => x.id === id);
    return g ? (locale === "en" ? g.name_en : g.name_el) : "—";
  };
  const thisMonday = mondayOf(athensToday());
  const showPast = sp.past === "1";
  const firstWeek = showPast ? mondayOf(p.season.startsOn) : addDays(thisMonday, -14);
  const mondays: string[] = [];
  for (let m = firstWeek; m <= p.season.endsOn; m = addDays(m, 7)) mondays.push(m);
  const hasPlan = p.weeks.length > 0;
  const fmtDay = (d: string) => format.dateTime(new Date(`${d}T12:00:00Z`), { day: "numeric", month: "short" });
  const fmtRange = (a: string, b: string) => (a === b ? fmtDay(a) : `${fmtDay(a)} – ${fmtDay(b)}`);
  const athletes = roster.map((r) => ({
    id: r.athlete.id,
    name: `${r.athlete.first_name} ${r.athlete.last_name}`,
    goalkeeper: r.athlete.position === "goalkeeper",
  }));
  const zoneName = (z: (typeof p.zones)[number]) => (locale === "en" ? z.name_en : z.name_el);

  return (
    <>
      <PageHeader title={t("periodization.title")} description={`${ts.teamName} · ${ts.seasonName}`} />
      <TrainingTabs />

      <div className="flex flex-col gap-6">
        <Card>
          <CardTitle>{t("periodization.targets")}</CardTitle>
          {p.targets.length === 0 ? (
            <p className="text-muted-foreground mb-4 text-sm">{t("periodization.noTargets")}</p>
          ) : (
            <div className="mb-4">
              <Table>
                <thead>
                  <tr>
                    <Th>{t("periodization.dates")}</Th>
                    <Th>{t("periodization.targetTitle")}</Th>
                    <Th>{t("periodization.track")}</Th>
                    <Th>{t("periodization.kind")}</Th>
                    <Th>{t("periodization.priority")}</Th>
                    {ts.canManage ? <Th className="w-10" /> : null}
                  </tr>
                </thead>
                <tbody>
                  {p.targets.map((x) => (
                    <tr key={x.id} className={cn(x.endsOn < athensToday() && "text-muted-foreground")}>
                      <Td className="whitespace-nowrap">{fmtRange(x.startsOn, x.endsOn)}</Td>
                      <Td>
                        {x.title}
                        {x.notes ? <span className="text-muted-foreground block text-xs">{x.notes}</span> : null}
                      </Td>
                      <Td>{agName(trackOf(x.ageGroupId))}</Td>
                      <Td>{t(`periodization.kinds.${x.kind}` as "periodization.kinds.other")}</Td>
                      <Td>
                        <Badge tone={x.priority === "A" ? "danger" : x.priority === "B" ? "warning" : "neutral"}>
                          {x.priority}
                        </Badge>
                      </Td>
                      {ts.canManage ? (
                        <Td>
                          <DeleteTargetButton id={x.id} label={x.title} />
                        </Td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </Table>
            </div>
          )}
          {ts.canManage ? (
            <details open={p.targets.length === 0} className="group">
              <summary className="text-primary mb-3 cursor-pointer text-sm font-medium">{t("periodization.addTarget")}</summary>
              <TargetForm
                tracks={p.ageGroups.map((g) => ({ id: g.id, name: locale === "en" ? g.name_en : g.name_el }))}
                defaultTrack={p.ownAgeGroupId}
              />
            </details>
          ) : null}
        </Card>

        <Card>
          <div className="mb-4 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <CardTitle>{t("periodization.timeline")}</CardTitle>
              <p className="text-muted-foreground max-w-2xl text-xs">{t("periodization.rules")}</p>
              <p className="text-muted-foreground mt-1 text-xs">
                {tracks.map((tr) => `${tr.name}: ${t(`periodization.profile.${tr.profile}`)}`).join(" · ")}
              </p>
            </div>
            {ts.canManage && p.targets.length > 0 ? <GeneratePlanButton /> : null}
          </div>
          {!hasPlan ? (
            <p className="text-muted-foreground text-sm">{t("periodization.noPlan")}</p>
          ) : (
            <>
              <Table>
                <thead>
                  <tr>
                    <Th>{t("periodization.week")}</Th>
                    {tracks.map((tr) => (
                      <Th key={tr.id}>{tr.name}</Th>
                    ))}
                    <Th>{t("periodization.targets")}</Th>
                  </tr>
                </thead>
                <tbody>
                  {mondays.map((m) => {
                    const sunday = addDays(m, 6);
                    const targets = p.targets.filter((x) => overlaps(x.startsOn, x.endsOn, m, sunday));
                    return (
                      <tr key={m} className={cn(m === thisMonday && "bg-surface", m < thisMonday && "opacity-60")}>
                        <Td className="whitespace-nowrap">
                          <Link href={`/training/periodization/${m}`} className="text-primary hover:underline">
                            {fmtDay(m)}
                          </Link>
                          {m === thisMonday ? (
                            <span className="text-muted-foreground ml-1 text-xs">({t("periodization.thisWeek")})</span>
                          ) : null}
                        </Td>
                        {tracks.map((tr) => {
                          const w = p.weeks.find((x) => x.ageGroupId === tr.id && x.weekStart === m);
                          return (
                            <Td key={tr.id}>
                              {w ? (
                                <div className="flex flex-col gap-1">
                                  <span className="flex flex-wrap items-center gap-1.5">
                                    <PhaseBadge phase={w.phase} />
                                    {w.isManual ? (
                                      <span className="text-muted-foreground text-[10px]">{t("periodization.manual")}</span>
                                    ) : null}
                                  </span>
                                  <span className="flex items-center gap-2">
                                    <LoadMeter load={w.load} />
                                    <ZoneBar zones={w.zones} className="h-2 w-24" />
                                  </span>
                                </div>
                              ) : (
                                <span className="text-muted-foreground">—</span>
                              )}
                            </Td>
                          );
                        })}
                        <Td className="text-xs">
                          {targets.map((x) => (
                            <span key={x.id} className="block">
                              <Badge tone={x.priority === "A" ? "danger" : x.priority === "B" ? "warning" : "neutral"}>
                                {x.priority}
                              </Badge>{" "}
                              {x.title} <span className="text-muted-foreground">({agName(trackOf(x.ageGroupId))})</span>
                            </span>
                          ))}
                        </Td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
              <div className="mt-3 flex flex-col gap-1">
                <Legend items={ZONE_COLORS.map((c, i) => ({ label: `Z${i + 1}`, color: c }))} />
                {!showPast ? (
                  <Link href="/training/periodization?past=1" className="text-primary text-xs hover:underline">
                    {t("periodization.showPast")}
                  </Link>
                ) : null}
              </div>
            </>
          )}
        </Card>

        <Card>
          <CardTitle>{t("periodization.zones")}</CardTitle>
          <Table>
            <thead>
              <tr>
                <Th>{t("periodization.zone")}</Th>
                <Th>{t("periodization.hr")}</Th>
                <Th>{t("periodization.lactate")}</Th>
                <Th>{t("periodization.content")}</Th>
                <Th>{t("periodization.pace")}</Th>
              </tr>
            </thead>
            <tbody>
              {p.zones.map((z, i) => (
                <tr key={z.code}>
                  <Td className="whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <span className="inline-block size-2.5 rounded-full" style={{ background: ZONE_COLORS[i] }} />
                      {z.code}
                    </span>
                    <span className="text-muted-foreground block text-xs">{zoneName(z)}</span>
                  </Td>
                  <Td className="text-xs">{z.hr_text ?? "—"}</Td>
                  <Td className="text-xs">{z.lactate_text ?? "—"}</Td>
                  <Td className="text-xs">{(locale === "en" ? z.content_en : z.content_el) ?? "—"}</Td>
                  <Td className="tabular text-xs whitespace-nowrap">
                    {z.paceRatioFast != null && z.paceRatioSlow != null
                      ? z.paceRatioFast === z.paceRatioSlow
                        ? "CSS"
                        : `${Math.round(z.paceRatioFast * 100)}–${Math.round(z.paceRatioSlow * 100)}%`
                      : z.paceRatioFast != null
                        ? `> ${Math.round(z.paceRatioFast * 100)}%`
                        : z.paceRatioSlow != null
                          ? `< ${Math.round(z.paceRatioSlow * 100)}%`
                          : "—"}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
          <p className="text-muted-foreground mt-2 text-xs">{t("periodization.paceFormula")}</p>

          <h3 className="mt-5 mb-1 text-sm font-semibold">{t("periodization.athletePaces")}</h3>
          <p className="text-muted-foreground mb-2 text-xs">{t("periodization.athletePacesHint")}</p>
          {athletes.some((a) => css[a.id]) ? (
            <Table>
              <thead>
                <tr>
                  <Th>{t("athletes.title")}</Th>
                  {p.zones.map((z) => (
                    <Th key={z.code}>{z.code}</Th>
                  ))}
                  <Th>{t("periodization.cssDate")}</Th>
                </tr>
              </thead>
              <tbody>
                {athletes
                  .filter((a) => css[a.id])
                  .map((a) => (
                    <tr key={a.id}>
                      <Td className="whitespace-nowrap">{a.name}</Td>
                      {p.zones.map((z) => (
                        <Td key={z.code} className="tabular text-xs whitespace-nowrap">
                          {formatZonePace(zonePace(css[a.id].css, z))}
                        </Td>
                      ))}
                      <Td className="text-muted-foreground text-xs whitespace-nowrap">{fmtDay(css[a.id].date)}</Td>
                    </tr>
                  ))}
              </tbody>
            </Table>
          ) : (
            <p className="text-muted-foreground text-sm">{t("periodization.noCss")}</p>
          )}
        </Card>

        <Card>
          <CardTitle>{t("periodization.groups")}</CardTitle>
          <p className="text-muted-foreground mb-3 text-xs">{t("periodization.groupsHint")}</p>
          <GroupsEditor groups={p.groups} athletes={athletes} canEdit={ts.canCoach} />
        </Card>
      </div>
    </>
  );
}
