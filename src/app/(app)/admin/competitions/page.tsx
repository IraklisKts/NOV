import { getTranslations } from "next-intl/server";
import { Card, CardTitle, Table, Td, Th } from "@/components/ui/display";
import { Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { getUserContext } from "@/lib/auth/context";
import { getCompetitionsAdmin, getStructure } from "@/features/admin/server/queries";
import { ActionForm } from "@/features/admin/components/action-form";
import { createCompetition } from "@/features/admin/server/actions";

export async function generateMetadata() {
  return { title: (await getTranslations())("admin.competitions") };
}

export default async function AdminCompetitionsPage() {
  const [t, ctx] = await Promise.all([getTranslations(), getUserContext()]);
  const org = ctx.organizations.find((o) => o.isAdmin);
  // The admin layout shows "no access"; pages render in parallel, so guard here too.
  if (!org) return null;
  const [competitions, { seasons }] = await Promise.all([getCompetitionsAdmin(org.id), getStructure(org.id)]);

  const num = (name: string, label: string, opts: { min: number; max: number; required?: boolean }) => (
    <Field label={label} htmlFor={`c-${name}`}>
      <Input
        id={`c-${name}`}
        name={name}
        type="number"
        inputMode="numeric"
        min={opts.min}
        max={opts.max}
        required={opts.required}
      />
    </Field>
  );

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardTitle>{t("admin.competitions")}</CardTitle>
        <Table>
          <thead>
            <tr>
              <Th>{t("common.name")}</Th>
              <Th>{t("admin.seasons")}</Th>
              <Th>{t("prep.rules")}</Th>
            </tr>
          </thead>
          <tbody>
            {competitions.map((c) => (
              <tr key={c.id}>
                <Td className="font-medium">
                  {c.name}
                  <span className="text-muted-foreground block text-xs">{t(`competitionLevel.${c.level as "youth"}`)}</span>
                </Td>
                <Td>{c.season?.name}</Td>
                <Td className="text-xs">
                  {t("prep.rulesSummary", {
                    min: c.roster_min,
                    max: c.roster_max,
                    field: c.field_players,
                    capMin: c.cap_number_min,
                    capMax: c.cap_number_max,
                    gkCaps: c.goalkeeper_caps.join(", ") || "—",
                  })}
                  <br />
                  {c.periods} × {Math.round(c.period_seconds / 60)}′ · {t(`overtimeRule.${c.overtime_rule}`)}
                  {c.birth_year_from || c.birth_year_to ? ` · ${c.birth_year_from ?? "…"}–${c.birth_year_to ?? "…"}` : ""}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>

      <Card>
        <CardTitle>{t("admin.newCompetition")}</CardTitle>
        <p className="text-muted-foreground mb-4 text-xs">{t("admin.rulesHelp")}</p>
        <ActionForm action={createCompetition} submitLabel={t("common.create")} className="grid gap-3 sm:grid-cols-3">
          <Field label={t("common.name")} htmlFor="c-name" className="sm:col-span-2">
            <Input id="c-name" name="name" required maxLength={120} />
          </Field>
          <Field label={t("admin.seasons")} htmlFor="c-season">
            <Select id="c-season" name="season_id" required>
              {seasons.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("admin.level")} htmlFor="c-level">
            <Select id="c-level" name="level">
              {(["domestic_league", "domestic_cup", "european", "friendly", "youth", "tournament"] as const).map((l) => (
                <option key={l} value={l}>
                  {t(`competitionLevel.${l}`)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("admin.gender")} htmlFor="c-gender">
            <Select id="c-gender" name="gender">
              {(["female", "male", "mixed"] as const).map((g) => (
                <option key={g} value={g}>
                  {t(`gender.${g}`)}
                </option>
              ))}
            </Select>
          </Field>
          <div />
          {num("birth_year_from", t("admin.birthYearFrom"), { min: 1950, max: 2100 })}
          {num("birth_year_to", t("admin.birthYearTo"), { min: 1950, max: 2100 })}
          <div />
          {num("roster_min", t("admin.rosterMin"), { min: 7, max: 30, required: true })}
          {num("roster_max", t("admin.rosterMax"), { min: 7, max: 30, required: true })}
          {num("field_players", t("admin.fieldPlayers"), { min: 3, max: 6, required: true })}
          {num("periods", t("admin.periods"), { min: 1, max: 8, required: true })}
          {num("period_minutes", t("admin.periodMinutes"), { min: 1, max: 30, required: true })}
          {num("timeouts_per_team", t("admin.timeouts"), { min: 0, max: 5 })}
          <Field label={t("admin.overtimeRule")} htmlFor="c-ot">
            <Select id="c-ot" name="overtime_rule">
              {(["none", "extra_periods", "penalty_shootout", "extra_periods_then_shootout"] as const).map((o) => (
                <option key={o} value={o}>
                  {t(`overtimeRule.${o}`)}
                </option>
              ))}
            </Select>
          </Field>
          {num("overtime_periods", t("admin.overtimePeriods"), { min: 1, max: 4 })}
          {num("overtime_minutes", t("admin.overtimeMinutes"), { min: 1, max: 15 })}
          {num("shootout_shooters", t("admin.shootoutShooters"), { min: 1, max: 10 })}
          {num("cap_number_min", t("admin.capMin"), { min: 1, max: 99, required: true })}
          {num("cap_number_max", t("admin.capMax"), { min: 1, max: 99, required: true })}
          <Field label={t("admin.goalkeeperCaps")} htmlFor="c-gk">
            <Input id="c-gk" name="goalkeeper_caps" placeholder="1,13" pattern="^(\d{1,2}(\s*,\s*\d{1,2})*)?$" />
          </Field>
          <Field label={t("admin.rulesNotes")} htmlFor="c-notes" className="sm:col-span-3">
            <Textarea id="c-notes" name="rules_notes" maxLength={2000} />
          </Field>
        </ActionForm>
      </Card>
    </div>
  );
}
