"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/display";
import { Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { cn } from "@/lib/utils";
import { MoreFields } from "@/components/ui/more-fields";
import { seriesSchema, sessionSchema, type SeriesInput, type SessionInput } from "../schemas";
import { durationMinutes, shiftEnd, type SessionDefaults } from "../domain/session-flow";
import { FOCUS_AREAS, FOCUS_COLORS } from "../domain/load";
import { createSeries, createSession, updateSession } from "../server/actions";

type Venue = { id: string; name: string };
const toNull = (v: unknown) => (v === "" || v == null ? null : v);
const toNumOrNull = (v: unknown) => (v === "" || v == null ? null : Number(v));

export function SessionForm({
  venues,
  sessionId,
  defaultValues,
}: {
  venues: Venue[];
  sessionId?: string;
  /** a new session comes with its day, times and venue already suggested */
  defaultValues: Pick<SessionInput, "date" | "start_time" | "end_time" | "venue_id"> & Partial<SessionInput>;
}) {
  const t = useTranslations();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);
  const form = useForm<SessionInput>({
    resolver: zodResolver(sessionSchema) as never,
    defaultValues: { title: "", objectives: "", description: "", intensity: null, focus: [], ...defaultValues },
  });
  const errors = form.formState.errors;
  const [startTime, endTime] = useWatch({ control: form.control, name: ["start_time", "end_time"] });
  const [lastStart, setLastStart] = useState(defaultValues.start_time);
  const focus = useWatch({ control: form.control, name: "focus" }) ?? [];
  const e = (k: keyof SessionInput) => {
    const m = form.formState.errors[k]?.message;
    return m ? t(`errors.${m}` as "errors.required") : undefined;
  };

  const onSubmit = form.handleSubmit((values) =>
    start(async () => {
      setServerError(null);
      const r = sessionId ? await updateSession(sessionId, values) : await createSession(values);
      if (!r.ok) return setServerError(r.error);
      router.push(sessionId ? `/training/${sessionId}` : `/training/${(r.data as { id: string }).id}`);
      router.refresh();
    }),
  );

  return (
    <form onSubmit={onSubmit} className="flex max-w-2xl flex-col gap-4" noValidate>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <Field label={t("common.date")} htmlFor="date" error={e("date")} className="col-span-2 min-w-0 sm:col-span-1">
          <Input id="date" type="date" {...form.register("date")} />
        </Field>
        <Field label={t("training.start")} htmlFor="start_time" error={e("start_time")} className="min-w-0">
          <Input
            id="start_time"
            type="time"
            step={300}
            {...form.register("start_time", {
              onChange: (ev) => {
                if (!ev.target.value) return;
                form.setValue("end_time", shiftEnd(lastStart, form.getValues("end_time"), ev.target.value));
                setLastStart(ev.target.value);
              },
            })}
          />
        </Field>
        <Field
          label={t("training.end")}
          htmlFor="end_time"
          error={e("end_time")}
          hint={durationHint(t, startTime, endTime)}
          className="min-w-0"
        >
          <Input id="end_time" type="time" step={300} {...form.register("end_time")} />
        </Field>
      </div>
      <VenueField t={t} venues={venues} register={form.register as never} />
      <MoreFields
        summary={t("training.optionalFields")}
        defaultOpen={Boolean(sessionId)}
        forceOpen={Boolean(errors.title || errors.objectives || errors.description || errors.focus || errors.intensity)}
      >
        <TitleFields t={t} register={form.register as never} />
        <Field label={t("training.description")} htmlFor="description">
          <Textarea id="description" {...form.register("description", { setValueAs: toNull })} />
        </Field>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium">{t("training.focusLabel")}</legend>
          <div className="flex flex-wrap gap-2">
            {FOCUS_AREAS.map((f) => {
              const on = focus.includes(f);
              return (
                <button
                  key={f}
                  type="button"
                  aria-pressed={on}
                  onClick={() => form.setValue("focus", on ? focus.filter((x) => x !== f) : [...focus, f], { shouldDirty: true })}
                  className={cn(
                    "flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm max-lg:min-h-11 max-lg:px-4",
                    on ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-surface",
                  )}
                >
                  <span className="inline-block size-2 rounded-full" style={{ background: FOCUS_COLORS[f] }} />
                  {t(`training.focus.${f}`)}
                </button>
              );
            })}
          </div>
        </fieldset>
        <Field label={t("training.intensity")} htmlFor="intensity" hint={t("common.optional")}>
          <Select id="intensity" {...form.register("intensity", { setValueAs: toNumOrNull })}>
            <option value="">{t("common.none")}</option>
            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
              <option key={n} value={n}>
                {n} · {t(`training.effort.${n}` as "training.effort.1")}
              </option>
            ))}
          </Select>
        </Field>
      </MoreFields>
      {serverError ? <Alert tone="danger">{t(`errors.${serverError}` as "errors.unexpected")}</Alert> : null}
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? t("common.saving") : sessionId ? t("common.save") : t("common.create")}
        </Button>
      </div>
    </form>
  );
}

type T = ReturnType<typeof useTranslations>;
type Register = ReturnType<
  typeof useForm<{ venue_id: string | null; title: string | null; objectives: string | null }>
>["register"];

/** "Length 1:45" under the end time, so a wrong hour is seen before saving. */
function durationHint(t: T, start: string, end: string) {
  const min = durationMinutes(start, end);
  return min == null
    ? undefined
    : t("training.duration", { value: `${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")}` });
}

function VenueField({ t, venues, register }: { t: T; venues: Venue[]; register: Register }) {
  return (
    <Field label={t("common.venue")} htmlFor="venue_id">
      <Select id="venue_id" {...register("venue_id", { setValueAs: toNull })}>
        <option value="">{t("common.none")}</option>
        {venues.map((v) => (
          <option key={v.id} value={v.id}>
            {v.name}
          </option>
        ))}
      </Select>
    </Field>
  );
}

function TitleFields({ t, register }: { t: T; register: Register }) {
  return (
    <>
      <Field label={t("training.sessionTitle")} htmlFor="title">
        <Input id="title" {...register("title", { setValueAs: toNull })} />
      </Field>
      <Field label={t("training.objectives")} htmlFor="objectives">
        <Textarea id="objectives" className="min-h-16" {...register("objectives", { setValueAs: toNull })} />
      </Field>
    </>
  );
}

export function SeriesForm({ venues, startsOn, defaults }: { venues: Venue[]; startsOn: string; defaults: SessionDefaults }) {
  const t = useTranslations();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);
  const [created, setCreated] = useState<number | null>(null);
  const form = useForm<SeriesInput>({
    resolver: zodResolver(seriesSchema) as never,
    defaultValues: {
      weekdays: [],
      starts_on: startsOn,
      until: "",
      ...defaults,
      title: "",
      objectives: "",
    },
  });
  const weekdays = useWatch({ control: form.control, name: "weekdays" }) ?? [];
  const [startTime, endTime] = useWatch({ control: form.control, name: ["start_time", "end_time"] });
  const [lastStart, setLastStart] = useState(defaults.start_time);
  const e = (k: keyof SeriesInput) => {
    const m = form.formState.errors[k]?.message;
    return m ? t(`errors.${m}` as "errors.required") : undefined;
  };

  const onSubmit = form.handleSubmit((values) =>
    start(async () => {
      setServerError(null);
      const r = await createSeries(values);
      if (!r.ok) return setServerError(r.error);
      setCreated(r.data.count);
      router.refresh();
    }),
  );

  return (
    <form onSubmit={onSubmit} className="flex max-w-2xl flex-col gap-4" noValidate>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">{t("training.weekdays")}</legend>
        <div className="flex flex-wrap gap-2">
          {[1, 2, 3, 4, 5, 6, 7].map((d) => {
            const on = weekdays.includes(d);
            return (
              <button
                type="button"
                key={d}
                aria-pressed={on}
                onClick={() =>
                  form.setValue("weekdays", on ? weekdays.filter((x) => x !== d) : [...weekdays, d].sort(), {
                    shouldValidate: true,
                  })
                }
                className={cn(
                  "h-11 min-w-14 rounded-md border px-3 text-sm",
                  on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background",
                )}
              >
                {t(`weekdays.${d}` as "weekdays.1")}
              </button>
            );
          })}
        </div>
        {e("weekdays") ? <p className="text-danger text-xs">{e("weekdays")}</p> : null}
      </fieldset>
      <div className="grid grid-cols-2 gap-4">
        <Field label={t("training.seriesFrom")} htmlFor="starts_on" error={e("starts_on")} className="min-w-0">
          <Input id="starts_on" type="date" {...form.register("starts_on")} />
        </Field>
        <Field label={t("training.seriesUntil")} htmlFor="until" error={e("until")} className="min-w-0">
          <Input id="until" type="date" {...form.register("until")} />
        </Field>
        <Field label={t("training.start")} htmlFor="s_start" error={e("start_time")} className="min-w-0">
          <Input
            id="s_start"
            type="time"
            step={300}
            {...form.register("start_time", {
              onChange: (ev) => {
                if (!ev.target.value) return;
                form.setValue("end_time", shiftEnd(lastStart, form.getValues("end_time"), ev.target.value));
                setLastStart(ev.target.value);
              },
            })}
          />
        </Field>
        <Field
          label={t("training.end")}
          htmlFor="s_end"
          error={e("end_time")}
          hint={durationHint(t, startTime, endTime)}
          className="min-w-0"
        >
          <Input id="s_end" type="time" step={300} {...form.register("end_time")} />
        </Field>
      </div>
      <VenueField t={t} venues={venues} register={form.register as never} />
      <TitleFields t={t} register={form.register as never} />
      {serverError ? <Alert tone="danger">{t(`errors.${serverError}` as "errors.unexpected")}</Alert> : null}
      {created != null ? <Alert tone="success">{t("training.seriesCreated", { count: created })}</Alert> : null}
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? t("common.saving") : t("common.create")}
        </Button>
      </div>
    </form>
  );
}
