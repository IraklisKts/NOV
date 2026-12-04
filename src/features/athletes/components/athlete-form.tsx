"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/display";
import { Field, Input, Select } from "@/components/ui/form-controls";
import {
  ATHLETE_STATUSES,
  athleteSchema,
  createAthleteSchema,
  POSITIONS,
  ROSTER_ROLES,
  type CreateAthleteInput,
} from "../schemas";
import { createAthlete, updateAthlete } from "../server/actions";

type TeamOption = { id: string; label: string };
type Props =
  | { mode: "create"; teams: TeamOption[]; defaultTeamId?: string; defaultValues?: undefined; athleteId?: undefined }
  | {
      mode: "edit";
      athleteId: string;
      defaultValues: Omit<CreateAthleteInput, "roster_role" | "team_season_id">;
      teams?: undefined;
      defaultTeamId?: undefined;
    };

export function AthleteForm(props: Props) {
  const t = useTranslations();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const form = useForm<CreateAthleteInput>({
    resolver: zodResolver(
      props.mode === "create"
        ? createAthleteSchema
        : athleteSchema.extend({
            roster_role: createAthleteSchema.shape.roster_role.optional(),
            team_season_id: createAthleteSchema.shape.team_season_id.optional(),
          }),
    ) as never,
    defaultValues: props.defaultValues
      ? { ...props.defaultValues, roster_role: "regular", team_season_id: "" }
      : {
          first_name: "",
          last_name: "",
          date_of_birth: "",
          position: "driver",
          default_cap_number: null,
          status: "active",
          roster_role: "regular",
          team_season_id: props.defaultTeamId ?? props.teams?.[0]?.id ?? "",
        },
  });
  const { register, handleSubmit, formState, setError } = form;
  const err = (name: keyof CreateAthleteInput) => {
    const m = formState.errors[name]?.message;
    return m ? t(`errors.${m}` as "errors.required") : undefined;
  };

  const onSubmit = handleSubmit((values) => {
    setServerError(null);
    setSaved(false);
    startTransition(async () => {
      const result =
        props.mode === "create"
          ? await createAthlete(values)
          : await updateAthlete(props.athleteId, {
              first_name: values.first_name,
              last_name: values.last_name,
              date_of_birth: values.date_of_birth,
              position: values.position,
              default_cap_number: values.default_cap_number,
              status: values.status,
            });
      if (!result.ok) {
        Object.entries(result.fieldErrors ?? {}).forEach(([k, v]) => setError(k as keyof CreateAthleteInput, { message: v[0] }));
        setServerError(result.error);
        return;
      }
      if (props.mode === "create" && result.data && "id" in result.data) {
        router.push(`/athletes/${result.data.id}`);
      } else {
        setSaved(true);
        router.refresh();
      }
    });
  });

  return (
    <form onSubmit={onSubmit} className="flex max-w-2xl flex-col gap-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("athletes.firstName")} htmlFor="first_name" error={err("first_name")}>
          <Input id="first_name" autoComplete="off" aria-invalid={!!formState.errors.first_name} {...register("first_name")} />
        </Field>
        <Field label={t("athletes.lastName")} htmlFor="last_name" error={err("last_name")}>
          <Input id="last_name" autoComplete="off" aria-invalid={!!formState.errors.last_name} {...register("last_name")} />
        </Field>
        <Field label={t("athletes.dateOfBirth")} htmlFor="date_of_birth" error={err("date_of_birth")}>
          <Input id="date_of_birth" type="date" aria-invalid={!!formState.errors.date_of_birth} {...register("date_of_birth")} />
        </Field>
        <Field label={t("athletes.position")} htmlFor="position" error={err("position")}>
          <Select id="position" {...register("position")}>
            {POSITIONS.map((p) => (
              <option key={p} value={p}>
                {t(`positions.${p}`)}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label={t("athletes.capNumber")}
          htmlFor="default_cap_number"
          error={err("default_cap_number")}
          hint={t("common.optional")}
        >
          <Input
            id="default_cap_number"
            type="number"
            inputMode="numeric"
            min={1}
            max={99}
            {...register("default_cap_number", { setValueAs: (v) => (v === "" || v == null ? null : Number(v)) })}
          />
        </Field>
        <Field label={t("athletes.status")} htmlFor="status">
          <Select id="status" {...register("status")}>
            {ATHLETE_STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(`athleteStatus.${s}`)}
              </option>
            ))}
          </Select>
        </Field>
        {props.mode === "create" ? (
          <Field label={t("athletes.team")} htmlFor="team_season_id" error={err("team_season_id")}>
            <Select id="team_season_id" {...register("team_season_id")}>
              {props.teams.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </Select>
          </Field>
        ) : null}
        {props.mode === "create" ? (
          <Field label={t("athletes.rosterRole")} htmlFor="roster_role">
            <Select id="roster_role" {...register("roster_role")}>
              {ROSTER_ROLES.map((r) => (
                <option key={r} value={r}>
                  {t(`rosterRole.${r}`)}
                </option>
              ))}
            </Select>
          </Field>
        ) : null}
      </div>
      <p className="text-muted-foreground text-xs">{t("athletes.minimisationNote")}</p>
      {serverError && serverError !== "validation" ? (
        <Alert tone="danger">{t(`errors.${serverError}` as "errors.unexpected")}</Alert>
      ) : null}
      {saved ? <Alert tone="success">{t("common.saved")}</Alert> : null}
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? t("common.saving") : props.mode === "create" ? t("common.create") : t("common.save")}
        </Button>
      </div>
    </form>
  );
}
