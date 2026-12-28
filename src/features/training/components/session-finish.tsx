"use client";

import { useOptimistic, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { CheckCircle2, Circle, CircleAlert, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/display";
import { cn } from "@/lib/utils";
import { missingItems, type SessionStep } from "../domain/session-flow";
import { setAthleteRpe, setRpeForUnrated, setSessionIntensity, setSessionStatus } from "../server/actions";
import type { AttendanceRow } from "./attendance-list";
import { goToStep } from "./session-steps";
import { SessionRating } from "./training-extras";

const EFFORT = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

/**
 * Closing a session on one screen: what is filled in, what is missing, and one
 * button to finish. Nothing is compulsory: a session can be closed with gaps.
 */
export function SessionFinish({
  sessionId,
  completed,
  rows,
  intensity: savedIntensity,
  metres,
  rating,
  canEdit,
  notes,
}: {
  sessionId: string;
  completed: boolean;
  rows: AttendanceRow[];
  intensity: number | null;
  metres: number;
  rating: number | null;
  canEdit: boolean;
  notes: ReactNode;
}) {
  const t = useTranslations();
  const format = useFormatter();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [intensity, setIntensity] = useOptimistic(savedIntensity);
  const trained = rows.filter((r) => r.record?.status === "present" || r.record?.status === "late");
  const [rpe, setRpe] = useOptimistic(
    Object.fromEntries(trained.map((r) => [r.athleteId, r.record?.rpe ?? null])) as Record<string, number | null>,
    (state, change: Record<string, number | null>) => ({ ...state, ...change }),
  );
  const unratedIds = trained.filter((r) => rpe[r.athleteId] == null).map((r) => r.athleteId);
  const unrecorded = rows.filter((r) => !r.record).length;
  const present = trained.length;
  const missing = missingItems({ unrecorded, intensity, unrated: unratedIds.length });

  const run = (optimistic: () => void, save: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      setError(null);
      optimistic();
      const r = await save();
      if (!r.ok) setError(r.error ?? "unexpected");
    });
  const effort = (n: number) => t(`training.effort.${n}` as "training.effort.1");

  return (
    <div className="flex flex-col gap-5">
      <Item
        done={rows.length > 0 && unrecorded === 0}
        title={t("training.attendance")}
        text={
          unrecorded > 0
            ? t("training.finish.unrecorded", { count: unrecorded })
            : t("training.presentCount", { present, total: rows.length })
        }
        action={unrecorded > 0 && canEdit ? <GoTo step="attendance">{t("training.finish.fill")}</GoTo> : null}
      />
      <Item
        optional
        done={metres > 0}
        title={t("swim.cardTitle")}
        text={metres > 0 ? t("swim.metres", { value: format.number(metres) }) : t("training.finish.noMetres")}
        action={metres === 0 && canEdit ? <GoTo step="swim">{t("training.finish.fill")}</GoTo> : null}
      />
      <Item
        done={intensity != null}
        title={t("training.finish.intensity")}
        text={intensity != null ? `${intensity} · ${effort(intensity)}` : t("training.finish.intensityNone")}
      >
        <div role="group" aria-label={t("training.finish.intensity")} className="grid grid-cols-5 gap-1.5 sm:grid-cols-10">
          {EFFORT.map((n) => (
            <button
              key={n}
              type="button"
              disabled={!canEdit}
              aria-pressed={intensity === n}
              aria-label={`${n} · ${effort(n)}`}
              onClick={() => {
                const next = intensity === n ? null : n;
                run(
                  () => setIntensity(next),
                  () => setSessionIntensity(sessionId, next),
                );
              }}
              className={cn(
                "tabular h-11 rounded-md border text-sm font-medium disabled:cursor-not-allowed",
                intensity === n ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-surface",
              )}
            >
              {n}
            </button>
          ))}
        </div>
      </Item>
      {trained.length > 0 ? (
        <Item
          done={unratedIds.length === 0}
          title={t("training.rpe")}
          text={t("training.finish.rpeCount", { done: trained.length - unratedIds.length, total: trained.length })}
        >
          <p className="text-muted-foreground text-xs">{t("training.rpeHint")}</p>
          {canEdit && intensity != null && unratedIds.length > 0 ? (
            <Button
              variant="secondary"
              className="h-auto min-h-11 self-start py-2 whitespace-normal"
              onClick={() =>
                run(
                  () => setRpe(Object.fromEntries(unratedIds.map((id) => [id, intensity]))),
                  () => setRpeForUnrated(sessionId, intensity),
                )
              }
            >
              {t("training.finish.rpeSame", { value: intensity, count: unratedIds.length })}
            </Button>
          ) : null}
          <details className="border-border rounded-md border">
            <summary className="flex min-h-11 cursor-pointer items-center px-3 text-sm font-medium">
              {t("training.finish.rpeEach")}
            </summary>
            <ul className="divide-border border-border divide-y border-t">
              {trained.map((r) => {
                const value = rpe[r.athleteId];
                return (
                  <li key={r.athleteId} className="flex items-center justify-between gap-3 px-3 py-1.5 text-sm">
                    <span className="min-w-0 break-words">{r.name}</span>
                    <select
                      aria-label={`${t("training.rpeShort")}: ${r.name}`}
                      disabled={!canEdit}
                      value={value ?? ""}
                      onChange={(e) => {
                        const next = e.target.value === "" ? null : Number(e.target.value);
                        run(
                          () => setRpe({ [r.athleteId]: next }),
                          () => setAthleteRpe(sessionId, r.athleteId, next),
                        );
                      }}
                      className={cn(
                        "border-border bg-background h-11 w-40 shrink-0 rounded-md border px-2 text-sm",
                        (value ?? 0) >= 8 && "border-danger text-danger",
                      )}
                    >
                      <option value="">—</option>
                      {EFFORT.map((n) => (
                        <option key={n} value={n}>
                          {n} · {effort(n)}
                        </option>
                      ))}
                    </select>
                  </li>
                );
              })}
            </ul>
          </details>
        </Item>
      ) : null}
      <Item optional done={rating != null} title={t("training.rating")} text={t("training.ratingHint")}>
        <SessionRating sessionId={sessionId} rating={rating} canEdit={canEdit} />
      </Item>
      {notes}
      {error ? <Alert tone="danger">{t(`errors.${error}` as "errors.unexpected")}</Alert> : null}
      {canEdit ? (
        <div className="border-border flex flex-col gap-2 border-t pt-4 sm:flex-row sm:items-center">
          {completed ? (
            <>
              <p className="text-success flex flex-1 items-center gap-2 text-sm font-medium" role="status">
                <CheckCircle2 className="size-5 shrink-0" aria-hidden /> {t("training.finish.done")}
              </p>
              <Button
                variant="outline"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    const r = await setSessionStatus(sessionId, "scheduled");
                    if (!r.ok) setError(r.error);
                    router.refresh();
                  })
                }
              >
                <RotateCcw aria-hidden /> {t("training.reinstate")}
              </Button>
            </>
          ) : (
            <>
              <Button
                size="lg"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    setError(null);
                    const r = await setSessionStatus(sessionId, "completed");
                    if (!r.ok) setError(r.error);
                    router.refresh();
                  })
                }
              >
                <CheckCircle2 aria-hidden /> {t("training.finish.complete")}
              </Button>
              <p className="text-muted-foreground text-xs">
                {missing.length > 0
                  ? t("training.finish.missing", {
                      items: missing.map((m) => t(`training.finish.item.${m}`)).join(", "),
                    })
                  : t("training.finish.ready")}
              </p>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}

/** One line of the check list; `optional` lines are never shown as a gap. */
function Item({
  done,
  optional = false,
  title,
  text,
  action,
  children,
}: {
  done: boolean;
  optional?: boolean;
  title: string;
  text: string;
  action?: ReactNode;
  children?: ReactNode;
}) {
  const Icon = done ? CheckCircle2 : optional ? Circle : CircleAlert;
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-start gap-3">
        <Icon
          className={cn("mt-0.5 size-5 shrink-0", done ? "text-success" : optional ? "text-muted-foreground" : "text-warning")}
          aria-hidden
        />
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold">{title}</h3>
          <p className="text-muted-foreground text-sm">{text}</p>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function GoTo({ step, children }: { step: SessionStep; children: ReactNode }) {
  return (
    <Button
      variant="outline"
      size="sm"
      className="shrink-0"
      onClick={() => {
        goToStep(step);
        window.scrollTo({ top: 0 });
      }}
    >
      {children}
    </Button>
  );
}
