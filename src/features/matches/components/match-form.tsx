"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/display";
import { Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { matchSchema, MATCH_STATUSES, resultSchema, type MatchInput, type ResultInput } from "../schemas";
import { createMatch, createOpponent, saveResult, updateMatch } from "../server/actions";

type Option = { id: string; label: string };
const toNull = (v: unknown) => (v === "" || v == null ? null : v);
const toNumOrNull = (v: unknown) => (v === "" || v == null ? null : Number(v));

export function MatchForm({
  opponents: initialOpponents,
  competitions,
  venues,
  matchId,
  defaultValues,
}: {
  opponents: Option[];
  competitions: Option[];
  venues: Option[];
  matchId?: string;
  defaultValues?: MatchInput;
}) {
  const t = useTranslations();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);
  const [opponents, setOpponents] = useState(initialOpponents);
  const [newOpp, setNewOpp] = useState("");
  const form = useForm<MatchInput>({
    resolver: zodResolver(matchSchema) as never,
    defaultValues: defaultValues ?? {
      opponent_id: "",
      competition_id: competitions[0]?.id ?? "",
      round_label: "",
      date: "",
      time: "17:00",
      is_home: true,
      venue_id: null,
      venue_text: "",
      notes: "",
    },
  });
  const e = (k: keyof MatchInput) => {
    const m = form.formState.errors[k]?.message;
    return m ? t(`errors.${m}` as "errors.required") : undefined;
  };

  const onSubmit = form.handleSubmit((values) =>
    start(async () => {
      setServerError(null);
      const r = matchId ? await updateMatch(matchId, values) : await createMatch(values);
      if (!r.ok) return setServerError(r.error);
      router.push(`/matches/${matchId ?? (r.data as { id: string }).id}`);
      router.refresh();
    }),
  );

  const addOpponent = () =>
    start(async () => {
      const r = await createOpponent({ club_name: newOpp, team_name: null, city: null });
      if (!r.ok) return setServerError(r.error);
      setOpponents((o) => [...o, { id: r.data.id, label: r.data.label }]);
      form.setValue("opponent_id", r.data.id, { shouldValidate: true });
      setNewOpp("");
    });

  if (competitions.length === 0) return <Alert tone="warning">{t("matches.noCompetitions")}</Alert>;

  return (
    <form onSubmit={onSubmit} className="flex max-w-2xl flex-col gap-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("matches.opponent")} htmlFor="opponent_id" error={e("opponent_id")}>
          <Select id="opponent_id" {...form.register("opponent_id")}>
            <option value="">—</option>
            {opponents.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("matches.newOpponent")} htmlFor="new_opponent" hint={t("common.optional")}>
          <div className="flex gap-2">
            <Input id="new_opponent" value={newOpp} onChange={(ev) => setNewOpp(ev.target.value)} maxLength={120} />
            <Button type="button" variant="secondary" disabled={!newOpp.trim() || pending} onClick={addOpponent}>
              {t("common.add")}
            </Button>
          </div>
        </Field>
        <Field label={t("matches.competition")} htmlFor="competition_id" error={e("competition_id")}>
          <Select id="competition_id" {...form.register("competition_id")}>
            {competitions.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("matches.round")} htmlFor="round_label" hint={t("common.optional")}>
          <Input id="round_label" {...form.register("round_label", { setValueAs: toNull })} />
        </Field>
        <Field label={t("common.date")} htmlFor="date" error={e("date")}>
          <Input id="date" type="date" {...form.register("date")} />
        </Field>
        <Field label={t("common.time")} htmlFor="time" error={e("time")}>
          <Input id="time" type="time" step={300} {...form.register("time")} />
        </Field>
        <Field label={t("matches.homeAway")} htmlFor="is_home">
          <Select id="is_home" {...form.register("is_home", { setValueAs: (v) => v === true || v === "true" })}>
            <option value="true">{t("matches.home")}</option>
            <option value="false">{t("matches.away")}</option>
          </Select>
        </Field>
        <Field label={t("common.venue")} htmlFor="venue_id">
          <Select id="venue_id" {...form.register("venue_id", { setValueAs: toNull })}>
            <option value="">—</option>
            {venues.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("matches.venueText")} htmlFor="venue_text" className="sm:col-span-2">
          <Input id="venue_text" {...form.register("venue_text", { setValueAs: toNull })} />
        </Field>
        <Field label={t("common.notes")} htmlFor="notes" className="sm:col-span-2">
          <Textarea id="notes" {...form.register("notes", { setValueAs: toNull })} />
        </Field>
      </div>
      {serverError ? <Alert tone="danger">{t(`errors.${serverError}` as "errors.unexpected")}</Alert> : null}
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? t("common.saving") : matchId ? t("common.save") : t("common.create")}
        </Button>
      </div>
    </form>
  );
}

export function ResultForm({ matchId, defaultValues }: { matchId: string; defaultValues: ResultInput }) {
  const t = useTranslations();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const form = useForm<ResultInput>({ resolver: zodResolver(resultSchema) as never, defaultValues });

  const onSubmit = form.handleSubmit((values) =>
    start(async () => {
      const r = await saveResult(matchId, values);
      setMsg(r.ok ? { ok: true, text: t("common.saved") } : { ok: false, text: t(`errors.${r.error}` as "errors.unexpected") });
      if (r.ok) router.refresh();
    }),
  );

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3" noValidate>
      <div className="grid grid-cols-3 gap-3">
        <Field label={t("common.status")} htmlFor="status" error={form.formState.errors.status ? t("errors.invalid") : undefined}>
          <Select id="status" {...form.register("status")}>
            {MATCH_STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(`matchStatus.${s}`)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("matches.ownScore")} htmlFor="own_score">
          <Input
            id="own_score"
            type="number"
            min={0}
            max={99}
            inputMode="numeric"
            {...form.register("own_score", { setValueAs: toNumOrNull })}
          />
        </Field>
        <Field
          label={t("matches.opponentScore")}
          htmlFor="opponent_score"
          error={form.formState.errors.opponent_score ? t("errors.required") : undefined}
        >
          <Input
            id="opponent_score"
            type="number"
            min={0}
            max={99}
            inputMode="numeric"
            {...form.register("opponent_score", { setValueAs: toNumOrNull })}
          />
        </Field>
      </div>
      {msg ? <Alert tone={msg.ok ? "success" : "danger"}>{msg.text}</Alert> : null}
      <div>
        <Button type="submit" variant="secondary" disabled={pending}>
          {t("matches.saveResult")}
        </Button>
      </div>
    </form>
  );
}
