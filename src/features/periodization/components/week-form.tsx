"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/display";
import { Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { useLeaveGuard } from "@/components/ui/leave-guard";
import { cn } from "@/lib/utils";
import { PHASES, type ContentSplit, type Phase, type ZoneSplit } from "../domain/plan";
import { resetWeek, updateWeek } from "../server/actions";
import { CONTENT_COLORS, CONTENT_KEYS, ZONE_COLORS } from "./display";

type Week = {
  id: string;
  phase: Phase;
  load: number;
  zones: ZoneSplit;
  content: ContentSplit;
  notes: string | null;
  isManual: boolean;
};

const CONTENT_FIELD: Record<keyof ContentSplit, string> = {
  swimLong: "swim_long",
  swimShort: "swim_short",
  technique: "technique",
  tactics: "tactics",
  games: "games",
};

/** Edit one planned week (phase, load, zone and content split). Saving marks it as hand-edited. */
export function WeekForm({ week, idPrefix }: { week: Week; idPrefix: string }) {
  const t = useTranslations();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [phase, setPhase] = useState(week.phase);
  const [load, setLoad] = useState(week.load);
  const [zones, setZones] = useState<number[]>([...week.zones]);
  const [content, setContent] = useState<ContentSplit>({ ...week.content });
  const [notes, setNotes] = useState(week.notes ?? "");
  const [message, setMessage] = useState<{ tone: "success" | "danger"; text: string } | null>(null);

  const dirty =
    phase !== week.phase ||
    load !== week.load ||
    zones.some((z, i) => z !== week.zones[i]) ||
    CONTENT_KEYS.some((k) => content[k] !== week.content[k]) ||
    notes !== (week.notes ?? "");
  const zoneSum = zones.reduce((a, b) => a + b, 0);
  const contentSum = CONTENT_KEYS.reduce((a, k) => a + content[k], 0);

  const save = async () => {
    setMessage(null);
    const r = await updateWeek(week.id, {
      phase,
      load,
      z1: zones[0],
      z2: zones[1],
      z3: zones[2],
      z4: zones[3],
      z5: zones[4],
      swim_long: content.swimLong,
      swim_short: content.swimShort,
      technique: content.technique,
      tactics: content.tactics,
      games: content.games,
      notes,
    });
    setMessage(
      r.ok
        ? { tone: "success", text: t("periodization.saved") }
        : { tone: "danger", text: t(`errors.${r.error}` as "errors.unexpected") },
    );
    if (r.ok) router.refresh();
    return r.ok;
  };
  const guard = useLeaveGuard({ when: dirty, onSave: save });
  const num = (v: string) => Math.max(0, Math.min(100, Math.round(Number(v) || 0)));

  return (
    <form
      className="flex flex-col gap-4"
      action={() =>
        start(async () => {
          await save();
        })
      }
    >
      {guard}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("periodization.phaseLabel")} htmlFor={`${idPrefix}-phase`}>
          <Select id={`${idPrefix}-phase`} value={phase} onChange={(e) => setPhase(e.target.value as Phase)}>
            {PHASES.map((p) => (
              <option key={p} value={p}>
                {t(`periodization.phase.${p}`)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("periodization.loadValue", { load })} htmlFor={`${idPrefix}-load`}>
          <input
            id={`${idPrefix}-load`}
            type="range"
            min={1}
            max={10}
            value={load}
            onChange={(e) => setLoad(Number(e.target.value))}
            className="accent-primary h-10"
          />
        </Field>
      </div>

      <fieldset>
        <legend className="mb-2 text-sm font-medium">
          {t("periodization.zoneSplit")}{" "}
          <span className={cn("text-xs", zoneSum === 100 ? "text-muted-foreground" : "text-danger")}>
            {t("periodization.sum", { sum: zoneSum })}
          </span>
        </legend>
        <div className="grid grid-cols-5 gap-2">
          {zones.map((z, i) => (
            <Field
              key={i}
              htmlFor={`${idPrefix}-z${i + 1}`}
              label={
                <span className="inline-flex items-center gap-1">
                  <span className="inline-block size-2 rounded-full" style={{ background: ZONE_COLORS[i] }} />Z{i + 1}
                </span>
              }
            >
              <Input
                id={`${idPrefix}-z${i + 1}`}
                type="number"
                inputMode="numeric"
                min={0}
                max={100}
                value={z}
                onChange={(e) => setZones(zones.map((x, j) => (j === i ? num(e.target.value) : x)))}
              />
            </Field>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-sm font-medium">
          {t("periodization.contentSplit")}{" "}
          <span className={cn("text-xs", contentSum === 100 ? "text-muted-foreground" : "text-danger")}>
            {t("periodization.sum", { sum: contentSum })}
          </span>
        </legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {CONTENT_KEYS.map((k) => (
            <Field
              key={k}
              htmlFor={`${idPrefix}-${CONTENT_FIELD[k]}`}
              label={
                <span className="inline-flex items-center gap-1">
                  <span className="inline-block size-2 shrink-0 rounded-full" style={{ background: CONTENT_COLORS[k] }} />
                  {t(`periodization.contentKind.${k}`)}
                </span>
              }
            >
              <Input
                id={`${idPrefix}-${CONTENT_FIELD[k]}`}
                type="number"
                inputMode="numeric"
                min={0}
                max={100}
                value={content[k]}
                onChange={(e) => setContent({ ...content, [k]: num(e.target.value) })}
              />
            </Field>
          ))}
        </div>
      </fieldset>

      <Field label={t("periodization.notes")} htmlFor={`${idPrefix}-notes`}>
        <Textarea id={`${idPrefix}-notes`} rows={2} maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>

      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending || !dirty || zoneSum !== 100 || contentSum !== 100}>
          {t("periodization.save")}
        </Button>
        {week.isManual ? (
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await resetWeek(week.id);
                if (!r.ok) setMessage({ tone: "danger", text: t(`errors.${r.error}` as "errors.unexpected") });
                router.refresh();
              })
            }
          >
            {t("periodization.resetWeek")}
          </Button>
        ) : null}
      </div>
      {message ? <Alert tone={message.tone}>{message.text}</Alert> : null}
    </form>
  );
}
