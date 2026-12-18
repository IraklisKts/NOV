import { getTranslations } from "next-intl/server";
import { Badge, Card, CardTitle, Table, Td, Th } from "@/components/ui/display";
import { Checkbox, Field, Input, Select } from "@/components/ui/form-controls";
import { getUserContext } from "@/lib/auth/context";
import { getMembers, getStructure } from "@/features/admin/server/queries";
import { ActionForm } from "@/features/admin/components/action-form";
import {
  addTeamSeason,
  assignStaff,
  createAgeGroup,
  createSeason,
  createTeam,
  createVenue,
  endStaffAssignment,
  rolloverTeamSeason,
  setSeasonStatus,
} from "@/features/admin/server/actions";

export async function generateMetadata() {
  return { title: (await getTranslations())("admin.title") };
}

export default async function AdminStructurePage() {
  const [t, ctx] = await Promise.all([getTranslations(), getUserContext()]);
  const org = ctx.organizations.find((o) => o.isAdmin);
  // The admin layout shows "no access"; pages render in parallel, so guard here too.
  if (!org) return null;
  const [s, members] = await Promise.all([getStructure(org.id), getMembers(org.id)]);
  const locale = ctx.locale;

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardTitle>{t("admin.organization")}</CardTitle>
        <p className="text-sm">
          {org.name} · {t("admin.photos")}:{" "}
          <Badge>{org.settings.athlete_photos_enabled ? t("common.yes") : t("admin.photosOff")}</Badge>
        </p>
      </Card>

      {/* Seasons */}
      <Card>
        <CardTitle>{t("admin.seasons")}</CardTitle>
        <Table className="mb-4">
          <thead>
            <tr>
              <Th>{t("common.name")}</Th>
              <Th>{t("admin.startsOn")}</Th>
              <Th>{t("admin.endsOn")}</Th>
              <Th>{t("common.status")}</Th>
            </tr>
          </thead>
          <tbody>
            {s.seasons.map((x) => (
              <tr key={x.id}>
                <Td className="font-medium">{x.name}</Td>
                <Td className="tabular">{x.starts_on}</Td>
                <Td className="tabular">{x.ends_on}</Td>
                <Td>
                  <ActionForm
                    action={setSeasonStatus}
                    submitLabel={t("common.save")}
                    variant="ghost"
                    className="flex items-center gap-2"
                  >
                    <input type="hidden" name="id" value={x.id} />
                    <Select name="status" defaultValue={x.status} aria-label={t("common.status")} className="h-8 w-40">
                      {(["planned", "active", "archived"] as const).map((st) => (
                        <option key={st} value={st}>
                          {t(`seasonStatus.${st}`)}
                        </option>
                      ))}
                    </Select>
                  </ActionForm>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
        <details>
          <summary className="text-primary cursor-pointer text-sm font-medium">{t("admin.newSeason")}</summary>
          <ActionForm action={createSeason} submitLabel={t("common.create")} className="mt-3 grid gap-3 sm:grid-cols-4">
            <Field label={t("admin.seasonName")} htmlFor="season-name">
              <Input id="season-name" name="name" required maxLength={40} />
            </Field>
            <Field label={t("admin.startsOn")} htmlFor="season-start">
              <Input id="season-start" name="starts_on" type="date" required />
            </Field>
            <Field label={t("admin.endsOn")} htmlFor="season-end">
              <Input id="season-end" name="ends_on" type="date" required />
            </Field>
            <Field label={t("common.status")} htmlFor="season-status">
              <Select id="season-status" name="status" defaultValue="planned">
                {(["planned", "active", "archived"] as const).map((st) => (
                  <option key={st} value={st}>
                    {t(`seasonStatus.${st}`)}
                  </option>
                ))}
              </Select>
            </Field>
          </ActionForm>
        </details>
      </Card>

      {/* Age groups */}
      <Card>
        <CardTitle>{t("admin.ageGroups")}</CardTitle>
        <p className="text-muted-foreground mb-3 text-xs">{t("admin.ageGroupNote")}</p>
        <ul className="mb-4 flex flex-wrap gap-2">
          {s.ageGroups.map((g) => (
            <li key={g.id}>
              <Badge tone="primary">
                {locale === "en" ? g.name_en : g.name_el} ({g.code})
              </Badge>
            </li>
          ))}
        </ul>
        <details>
          <summary className="text-primary cursor-pointer text-sm font-medium">{t("admin.newAgeGroup")}</summary>
          <ActionForm action={createAgeGroup} submitLabel={t("common.create")} className="mt-3 grid gap-3 sm:grid-cols-3">
            <Field label={t("admin.code")} htmlFor="ag-code">
              <Input id="ag-code" name="code" required maxLength={30} />
            </Field>
            <Field label={t("admin.nameEl")} htmlFor="ag-el">
              <Input id="ag-el" name="name_el" required />
            </Field>
            <Field label={t("admin.nameEn")} htmlFor="ag-en">
              <Input id="ag-en" name="name_en" required />
            </Field>
            <Field label={t("admin.gender")} htmlFor="ag-gender">
              <Select id="ag-gender" name="gender_scope">
                {(["female", "male", "mixed"] as const).map((g) => (
                  <option key={g} value={g}>
                    {t(`gender.${g}`)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t("admin.description")} htmlFor="ag-desc" className="sm:col-span-2">
              <Input id="ag-desc" name="description" maxLength={200} />
            </Field>
          </ActionForm>
        </details>
      </Card>

      {/* Teams */}
      <Card>
        <CardTitle>{t("admin.teams")}</CardTitle>
        <ul className="mb-4 flex flex-col gap-1 text-sm">
          {s.teams.map((team) => (
            <li key={team.id}>
              <span className="font-medium">{team.name}</span> ({team.short_name}) · {t(`gender.${team.gender}`)} ·{" "}
              {locale === "en" ? team.age_group?.name_en : team.age_group?.name_el}
            </li>
          ))}
        </ul>
        <details>
          <summary className="text-primary cursor-pointer text-sm font-medium">{t("admin.newTeam")}</summary>
          <ActionForm action={createTeam} submitLabel={t("common.create")} className="mt-3 grid gap-3 sm:grid-cols-4">
            <Field label={t("admin.teamName")} htmlFor="team-name">
              <Input id="team-name" name="name" required maxLength={80} />
            </Field>
            <Field label={t("admin.shortName")} htmlFor="team-short">
              <Input id="team-short" name="short_name" required maxLength={20} />
            </Field>
            <Field label={t("admin.gender")} htmlFor="team-gender">
              <Select id="team-gender" name="gender">
                {(["female", "male", "mixed"] as const).map((g) => (
                  <option key={g} value={g}>
                    {t(`gender.${g}`)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t("admin.ageGroup")} htmlFor="team-age">
              <Select id="team-age" name="age_group_id" required>
                {s.ageGroups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {locale === "en" ? g.name_en : g.name_el}
                  </option>
                ))}
              </Select>
            </Field>
          </ActionForm>
        </details>
      </Card>

      {/* Team seasons & staff */}
      <Card>
        <CardTitle>{t("admin.teamSeasons")}</CardTitle>
        <div className="mb-4 flex flex-col gap-4">
          {s.teamSeasons.map((ts) => (
            <div key={ts.id} className="border-border rounded-md border p-3">
              <p className="mb-2 font-medium">
                {ts.team?.name} · {ts.season?.name} {ts.season ? <Badge>{t(`seasonStatus.${ts.season.status}`)}</Badge> : null}
              </p>
              <ul className="mb-3 flex flex-col gap-1 text-sm">
                {(ts.staff ?? []).length === 0 ? <li className="text-muted-foreground">{t("team.noStaff")}</li> : null}
                {(ts.staff ?? []).map((st) => (
                  <li key={st.id} className="flex flex-wrap items-center gap-2">
                    <span>{st.user?.full_name}</span>
                    <Badge tone="primary">{t(`staffRole.${st.role}`)}</Badge>
                    {st.ends_on ? (
                      <Badge>
                        {t("common.to")} {st.ends_on}
                      </Badge>
                    ) : (
                      <ActionForm
                        action={endStaffAssignment}
                        submitLabel={t("admin.endAssignment")}
                        variant="ghost"
                        className="inline"
                      >
                        <input type="hidden" name="id" value={st.id} />
                      </ActionForm>
                    )}
                  </li>
                ))}
              </ul>
              <ActionForm
                action={assignStaff}
                submitLabel={t("admin.assignStaff")}
                variant="secondary"
                className="grid gap-2 sm:grid-cols-3"
              >
                <input type="hidden" name="team_season_id" value={ts.id} />
                <Select name="user_id" aria-label={t("admin.user")} required>
                  {members.map((m) => (
                    <option key={m.user_id} value={m.user_id}>
                      {m.user?.full_name}
                    </option>
                  ))}
                </Select>
                <Select name="role" aria-label={t("admin.role")}>
                  {(["head_coach", "assistant_coach", "analyst"] as const).map((r) => (
                    <option key={r} value={r}>
                      {t(`staffRole.${r}`)}
                    </option>
                  ))}
                </Select>
              </ActionForm>
              <details className="mt-3">
                <summary className="text-primary cursor-pointer text-sm">{t("admin.rollover")}</summary>
                <p className="text-muted-foreground mt-2 text-xs">{t("admin.rolloverHelp")}</p>
                <ActionForm
                  action={rolloverTeamSeason}
                  submitLabel={t("admin.rollover")}
                  variant="secondary"
                  className="mt-2 grid gap-2 sm:grid-cols-3"
                >
                  <input type="hidden" name="team_season_id" value={ts.id} />
                  <Select name="season_id" aria-label={t("admin.targetSeason")} required>
                    {s.seasons
                      .filter((x) => x.name !== ts.season?.name)
                      .map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.name}
                        </option>
                      ))}
                  </Select>
                  <label className="flex items-center gap-2 text-sm">
                    <Checkbox name="copy_staff" defaultChecked /> {t("admin.copyStaff")}
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    <Checkbox name="copy_roster" defaultChecked /> {t("admin.copyRoster")}
                  </label>
                </ActionForm>
              </details>
            </div>
          ))}
        </div>
        <details>
          <summary className="text-primary cursor-pointer text-sm font-medium">{t("admin.addTeamToSeason")}</summary>
          <ActionForm action={addTeamSeason} submitLabel={t("common.create")} className="mt-3 grid gap-3 sm:grid-cols-3">
            <Field label={t("admin.teams")} htmlFor="ts-team">
              <Select id="ts-team" name="team_id" required>
                {s.teams.map((team) => (
                  <option key={team.id} value={team.id}>
                    {team.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t("admin.seasons")} htmlFor="ts-season">
              <Select id="ts-season" name="season_id" required>
                {s.seasons.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t("common.venue")} htmlFor="ts-venue">
              <Select id="ts-venue" name="default_venue_id">
                <option value="">—</option>
                {s.venues.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </Select>
            </Field>
          </ActionForm>
        </details>
      </Card>

      {/* Venues */}
      <Card>
        <CardTitle>{t("admin.venues")}</CardTitle>
        <ul className="mb-4 flex flex-col gap-1 text-sm">
          {s.venues.map((v) => (
            <li key={v.id}>
              {v.name}
              {v.pool_length_m ? ` · ${v.pool_length_m}×${v.pool_width_m} m` : ""}
              {v.is_home ? <Badge className="ml-2">{t("admin.isHome")}</Badge> : null}
            </li>
          ))}
        </ul>
        <details>
          <summary className="text-primary cursor-pointer text-sm font-medium">{t("admin.newVenue")}</summary>
          <ActionForm action={createVenue} submitLabel={t("common.create")} className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label={t("common.name")} htmlFor="v-name">
              <Input id="v-name" name="name" required maxLength={120} />
            </Field>
            <Field label={t("admin.address")} htmlFor="v-address">
              <Input id="v-address" name="address" maxLength={200} />
            </Field>
            <Field label={t("admin.poolLength")} htmlFor="v-len">
              <Input id="v-len" name="pool_length_m" type="number" min={10} max={50} />
            </Field>
            <Field label={t("admin.poolWidth")} htmlFor="v-wid">
              <Input id="v-wid" name="pool_width_m" type="number" min={5} max={30} />
            </Field>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox name="is_home" /> {t("admin.isHome")}
            </label>
          </ActionForm>
        </details>
      </Card>
    </div>
  );
}
