"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/display";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { drillFormSchema, type DrillFormInput } from "../schemas";
import { saveDrill } from "../server/actions";

type Category = { id: string; name_el: string; name_en: string };
const toNull = (v: unknown) => (v === "" || v == null ? null : v);
const toNum = (v: unknown) => (v === "" || v == null ? null : Number(v));

export function DrillForm({
  categories,
  drillId,
  defaultValues,
}: {
  categories: Category[];
  drillId?: string;
  defaultValues?: DrillFormInput;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);
  const form = useForm<DrillFormInput>({
    resolver: zodResolver(drillFormSchema) as never,
    defaultValues: defaultValues ?? {
      name: "",
      description: "",
      objective: "",
      difficulty: 3,
      duration_minutes: null,
      min_athletes: null,
      max_athletes: null,
      equipment: "",
      instructions: "",
      video_urls: "",
      coaching_notes: "",
      visibility: "organization",
      category_ids: [],
    },
  });
  const err = (k: keyof DrillFormInput) => {
    const m = form.formState.errors[k]?.message;
    return m ? t(`errors.${m}` as "errors.required") : undefined;
  };

  const onSubmit = form.handleSubmit((values) =>
    start(async () => {
      setServerError(null);
      const r = await saveDrill(drillId ?? null, values);
      if (!r.ok) return setServerError(r.error);
      router.push(`/drills/${r.data.id}`);
      router.refresh();
    }),
  );

  return (
    <form onSubmit={onSubmit} className="flex max-w-3xl flex-col gap-4" noValidate>
      <Field label={t("drills.name")} htmlFor="d-name" error={err("name")}>
        <Input id="d-name" maxLength={160} {...form.register("name")} />
      </Field>
      <div className="grid items-end gap-4 sm:grid-cols-4">
        <Field label={t("drills.difficulty")} htmlFor="d-diff">
          <Select id="d-diff" {...form.register("difficulty", { setValueAs: Number })}>
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("drills.duration")} htmlFor="d-dur" error={err("duration_minutes")}>
          <Input id="d-dur" type="number" min={1} max={180} {...form.register("duration_minutes", { setValueAs: toNum })} />
        </Field>
        <Field label={t("drills.minAthletes")} htmlFor="d-min" error={err("min_athletes")}>
          <Input id="d-min" type="number" min={1} max={40} {...form.register("min_athletes", { setValueAs: toNum })} />
        </Field>
        <Field label={t("drills.maxAthletes")} htmlFor="d-max" error={err("max_athletes")}>
          <Input id="d-max" type="number" min={1} max={40} {...form.register("max_athletes", { setValueAs: toNum })} />
        </Field>
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">{t("drills.categories")}</legend>
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          {categories.map((c) => (
            <label key={c.id} className="flex items-center gap-2 text-sm">
              <Checkbox value={c.id} {...form.register("category_ids")} /> {locale === "en" ? c.name_en : c.name_el}
            </label>
          ))}
        </div>
      </fieldset>
      <Field label={t("drills.objective")} htmlFor="d-obj">
        <Textarea id="d-obj" className="min-h-16" {...form.register("objective", { setValueAs: toNull })} />
      </Field>
      <Field label={t("drills.description")} htmlFor="d-desc">
        <Textarea id="d-desc" {...form.register("description", { setValueAs: toNull })} />
      </Field>
      <Field label={t("drills.instructions")} htmlFor="d-instr" hint={t("drills.instructionsHelp")}>
        <Textarea id="d-instr" className="min-h-32" {...form.register("instructions")} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("drills.equipment")} htmlFor="d-eq" hint={t("drills.equipmentHelp")}>
          <Input id="d-eq" {...form.register("equipment")} />
        </Field>
        <Field label={t("drills.visibility")} htmlFor="d-vis">
          <Select id="d-vis" {...form.register("visibility")}>
            <option value="organization">{t("drills.visibilityOrg")}</option>
            <option value="private">{t("drills.visibilityPrivate")}</option>
          </Select>
        </Field>
      </div>
      <Field label={t("drills.videos")} htmlFor="d-vid" hint={t("drills.videosHelp")} error={err("video_urls")}>
        <Textarea id="d-vid" className="min-h-16 font-mono text-xs" {...form.register("video_urls")} />
      </Field>
      <Field label={t("drills.coachingNotes")} htmlFor="d-notes">
        <Textarea id="d-notes" {...form.register("coaching_notes", { setValueAs: toNull })} />
      </Field>
      {serverError ? <Alert tone="danger">{t(`errors.${serverError}` as "errors.unexpected")}</Alert> : null}
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? t("common.saving") : drillId ? t("common.save") : t("common.create")}
        </Button>
      </div>
    </form>
  );
}
