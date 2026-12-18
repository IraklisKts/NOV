"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { Button, ButtonLink } from "@/components/ui/button";
import { Alert, Badge } from "@/components/ui/display";
import { Checkbox, Field, Input } from "@/components/ui/form-controls";
import { cn } from "@/lib/utils";
import { addDays, isoWeekday, overlaps } from "../domain/dates";
import type { ContentSplit, Phase } from "../domain/plan";
import { planWeekSessions } from "../domain/week-template";
import { createWeekSessions } from "../server/actions";
import { ZONE_COLORS } from "./display";

type Range = { startsOn: string; endsOn: string };

export function WeekSessions({
  weekStart,
  primary,
  secondary,
  canCreate,
  existingSessions,
}: {
  weekStart: string;
  primary: { phase: Phase; load: number; content: ContentSplit; competitions: Range[]; matches?: string[] };
  secondary: { name: string; phase: Phase; competitions: Range[] } | null;
  canCreate: boolean;
  existingSessions: number;
}) {
  const t = useTranslations();
  const format = useFormatter();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [amDays, setAmDays] = useState<number[]>([1, 3, 5]);
  const [jointDays, setJointDays] = useState<number[]>(secondary ? [4, 5, 6] : []);
  const [amTime, setAmTime] = useState("07:00");
  const [pmTime, setPmTime] = useState("17:30");
  const [message, setMessage] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [created, setCreated] = useState(false);

  const sessions = useMemo(
    () =>
      planWeekSessions({
        weekStart,
        primary,
        secondary: secondary && jointDays.length ? secondary : null,
        amDays,
        jointDays,
      }),
    [weekStart, primary, secondary, amDays, jointDays],
  );
  const days = Array.from({ length: 6 }, (_, i) => addDays(weekStart, i));
  const toggle = (list: number[], set: (v: number[]) => void, d: number) =>
    set(list.includes(d) ? list.filter((x) => x !== d) : [...list, d].sort());
  const dayName = (d: string) =>
    format.dateTime(new Date(`${d}T12:00:00Z`), { weekday: "short", day: "numeric", month: "numeric" });

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 lg:grid-cols-4">
        <fieldset className="lg:col-span-2">
          <legend className="mb-1.5 text-sm font-medium">{t("periodization.amDays")}</legend>
          <div className="flex flex-wrap gap-3">
            {days.map((d) => (
              <label key={d} className="flex items-center gap-1.5 text-sm">
                <Checkbox checked={amDays.includes(isoWeekday(d))} onChange={() => toggle(amDays, setAmDays, isoWeekday(d))} />
                {format.dateTime(new Date(`${d}T12:00:00Z`), { weekday: "short" })}
              </label>
            ))}
          </div>
        </fieldset>
        {secondary ? (
          <fieldset className="lg:col-span-2">
            <legend className="mb-1.5 text-sm font-medium">{t("periodization.jointDays", { name: secondary.name })}</legend>
            <div className="flex flex-wrap gap-3">
              {days.map((d) => (
                <label key={d} className="flex items-center gap-1.5 text-sm">
                  <Checkbox
                    checked={jointDays.includes(isoWeekday(d))}
                    onChange={() => toggle(jointDays, setJointDays, isoWeekday(d))}
                  />
                  {format.dateTime(new Date(`${d}T12:00:00Z`), { weekday: "short" })}
                </label>
              ))}
            </div>
          </fieldset>
        ) : null}
        <Field label={t("periodization.amTime")} htmlFor="week-am-time">
          <Input id="week-am-time" type="time" value={amTime} onChange={(e) => setAmTime(e.target.value)} />
        </Field>
        <Field label={t("periodization.pmTime")} htmlFor="week-pm-time">
          <Input id="week-pm-time" type="time" value={pmTime} onChange={(e) => setPmTime(e.target.value)} />
        </Field>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {days.map((d) => {
          const list = sessions.filter((s) => s.date === d);
          const competing =
            primary.competitions.some((c) => overlaps(c.startsOn, c.endsOn, d, d)) || (primary.matches ?? []).includes(d);
          return (
            <div key={d} className="border-border flex flex-col gap-2 rounded-md border p-2.5">
              <p className="text-sm font-semibold">{dayName(d)}</p>
              {competing ? <Badge tone="danger">{t("periodization.competitionDay")}</Badge> : null}
              {!competing && list.length === 0 ? (
                <p className="text-muted-foreground text-xs">{t("periodization.restDay")}</p>
              ) : null}
              {list.map((s, i) => (
                <div key={i} className={cn("bg-surface rounded p-2", s.joint && "ring-primary/40 ring-1")}>
                  <p className="flex flex-wrap items-center gap-1 text-xs font-medium">
                    {t(`periodization.slot.${s.slot}`)} · {s.minutes}′
                    {s.joint ? <Badge tone="primary">{t("periodization.joint")}</Badge> : null}
                  </p>
                  <p className="text-muted-foreground text-[11px]">
                    {t(`periodization.sessionKind.${s.kind}`)} · {t("periodization.intensity", { value: s.intensity })}
                  </p>
                  <ul className="mt-1.5 flex flex-col gap-0.5 text-xs">
                    {s.blocks.map((b, j) => (
                      <li key={j} className="flex items-start justify-between gap-2">
                        <span className="inline-flex items-start gap-1">
                          {b.zone ? (
                            <span
                              className="mt-1 inline-block size-2 shrink-0 rounded-full"
                              style={{ background: ZONE_COLORS[Number(b.zone[1]) - 1] }}
                              title={b.zone}
                            />
                          ) : null}
                          <span>
                            {t(`periodization.block.${b.kind}`)}
                            {b.zone ? ` (${b.zone})` : ""}
                          </span>
                        </span>
                        <span className="tabular text-muted-foreground shrink-0">{b.minutes}′</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              {list.some((s) => s.blocks.some((b) => b.zone)) ? (
                <Link
                  href={`/training/calendar?month=${d.slice(0, 7)}&day=${d}`}
                  className="text-primary mt-auto text-xs hover:underline"
                >
                  {t("periodization.swimSetsLink")}
                </Link>
              ) : null}
            </div>
          );
        })}
      </div>

      {canCreate ? (
        <div className="flex flex-wrap items-center gap-2">
          {existingSessions === 0 && !created ? (
            <Button
              disabled={pending || sessions.length === 0}
              onClick={() =>
                start(async () => {
                  setMessage(null);
                  const r = await createWeekSessions({
                    week_start: weekStart,
                    am_days: amDays,
                    joint_days: jointDays,
                    am_time: amTime,
                    pm_time: pmTime,
                  });
                  if (r.ok) {
                    setCreated(true);
                    setMessage({ tone: "success", text: t("periodization.created", { count: r.data.count }) });
                  } else setMessage({ tone: "danger", text: t(`errors.${r.error}` as "errors.unexpected") });
                  router.refresh();
                })
              }
            >
              {t("periodization.createSessions")}
            </Button>
          ) : (
            <p className="text-muted-foreground text-sm">{created ? null : t("errors.weekHasSessions")}</p>
          )}
          <ButtonLink variant="outline" href={`/training?week=${weekStart}`}>
            {t("periodization.openWeek")}
          </ButtonLink>
        </div>
      ) : null}
      {message ? <Alert tone={message.tone}>{message.text}</Alert> : null}
    </div>
  );
}
