"use client";

import { useOptimistic, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Alert, CapToken } from "@/components/ui/display";
import { cn } from "@/lib/utils";
import { ATTENDANCE_STATUSES, type AttendanceStatus } from "../domain/attendance";
import { markAllPresent, recordAttendance, setAthleteRpe, setRpeForUnrated } from "../server/actions";

type Row = {
  athleteId: string;
  name: string;
  position: string;
  cap: number | null;
  record: { status: AttendanceStatus; minutes_late: number | null; rpe?: number | null } | null;
};

const tone: Record<AttendanceStatus, string> = {
  present: "border-success bg-success text-white",
  late: "border-warning bg-warning text-white",
  absent: "border-danger bg-danger text-white",
  excused: "border-info bg-info text-white",
};

/**
 * Poolside attendance: one tap per athlete, autosaves, optimistic. Once the session
 * has started (`rpeEnabled`), athletes who trained get a 1–10 effort (RPE) picker.
 */
export function AttendanceList({
  sessionId,
  rows,
  canEdit,
  rpeEnabled = false,
}: {
  sessionId: string;
  rows: Row[];
  canEdit: boolean;
  rpeEnabled?: boolean;
}) {
  const t = useTranslations();
  const [, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [rpe, setRpe] = useState<Record<string, number | null>>(() =>
    Object.fromEntries(rows.map((r) => [r.athleteId, r.record?.rpe ?? null])),
  );
  const saveRpe = (athleteId: string, value: number | null) =>
    start(async () => {
      setError(null);
      setRpe((m) => ({ ...m, [athleteId]: value }));
      const r = await setAthleteRpe(sessionId, athleteId, value);
      if (!r.ok) setError(r.error);
    });
  const [optimistic, setOptimistic] = useOptimistic(
    rows,
    (state, update: { athleteIds: string[]; status: AttendanceStatus; minutes?: number | null }) =>
      state.map((r) =>
        update.athleteIds.includes(r.athleteId)
          ? { ...r, record: { status: update.status, minutes_late: update.minutes ?? r.record?.minutes_late ?? null } }
          : r,
      ),
  );

  const present = optimistic.filter((r) => r.record?.status === "present" || r.record?.status === "late").length;
  const unrecorded = optimistic.filter((r) => !r.record).map((r) => r.athleteId);
  const unrated = optimistic.filter(
    (r) => (r.record?.status === "present" || r.record?.status === "late") && rpe[r.athleteId] == null,
  ).length;
  const rpeForAll = (value: number) =>
    start(async () => {
      setError(null);
      const r = await setRpeForUnrated(sessionId, value);
      if (!r.ok) return setError(r.error);
      setRpe((m) => ({ ...m, ...Object.fromEntries(r.data.map((id) => [id, value])) }));
    });

  const set = (athleteId: string, status: AttendanceStatus, minutes: number | null = null) =>
    start(async () => {
      setError(null);
      setOptimistic({ athleteIds: [athleteId], status, minutes });
      const r = await recordAttendance({ session_id: sessionId, athlete_id: athleteId, status, minutes_late: minutes });
      if (!r.ok) setError(r.error);
    });

  if (rows.length === 0) return <p className="text-muted-foreground text-sm">{t("training.noRoster")}</p>;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="tabular text-sm font-medium">{t("training.presentCount", { present, total: rows.length })}</p>
        {canEdit && unrecorded.length > 0 ? (
          <Button
            variant="secondary"
            onClick={() =>
              start(async () => {
                setError(null);
                setOptimistic({ athleteIds: unrecorded, status: "present" });
                const r = await markAllPresent(sessionId, unrecorded);
                if (!r.ok) setError(r.error);
              })
            }
          >
            {t("training.markAllPresent")}
          </Button>
        ) : null}
      </div>
      {rpeEnabled ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-muted-foreground text-xs">{t("training.rpeHint")}</p>
          {canEdit && unrated > 0 ? (
            <select
              aria-label={t("training.rpeForAll", { count: unrated })}
              value=""
              onChange={(e) => e.target.value && rpeForAll(Number(e.target.value))}
              className="border-border bg-background h-11 rounded-md border px-2 text-sm"
            >
              <option value="">{t("training.rpeForAll", { count: unrated })}</option>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                <option key={n} value={n}>
                  {t("training.rpeShort")} {n} · {t(`training.effort.${n}` as "training.effort.1")}
                </option>
              ))}
            </select>
          ) : null}
        </div>
      ) : null}
      {error ? <Alert tone="danger">{t(`errors.${error}` as "errors.unexpected")}</Alert> : null}
      <ul className="divide-border border-border flex flex-col divide-y rounded-md border">
        {optimistic.map((r) => (
          <li key={r.athleteId} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <CapToken number={r.cap} goalkeeper={r.position === "goalkeeper"} />
              <span className="font-medium">{r.name}</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={r.name}>
              {ATTENDANCE_STATUSES.map((s) => {
                const active = r.record?.status === s;
                return (
                  <button
                    key={s}
                    type="button"
                    disabled={!canEdit}
                    aria-pressed={active}
                    onClick={() => set(r.athleteId, s, s === "late" ? (r.record?.minutes_late ?? null) : null)}
                    className={cn(
                      "h-11 min-w-20 rounded-md border px-2 text-xs font-medium disabled:cursor-not-allowed",
                      active ? tone[s] : "border-border bg-background text-foreground hover:bg-surface",
                    )}
                  >
                    {t(`attendanceStatus.${s}`)}
                  </button>
                );
              })}
              {r.record?.status === "late" && canEdit ? (
                <input
                  type="number"
                  min={1}
                  max={240}
                  inputMode="numeric"
                  aria-label={t("training.minutesLate")}
                  placeholder={t("training.minutesLate")}
                  defaultValue={r.record.minutes_late ?? ""}
                  onBlur={(e) => {
                    const n = e.target.value === "" ? null : Number(e.target.value);
                    if (n !== r.record?.minutes_late) set(r.athleteId, "late", n);
                  }}
                  className="border-border bg-background h-11 w-28 rounded-md border px-2 text-sm"
                />
              ) : null}
              {rpeEnabled && (r.record?.status === "present" || r.record?.status === "late") ? (
                <select
                  aria-label={`${t("training.rpe")}: ${r.name}`}
                  title={t("training.rpeHint")}
                  disabled={!canEdit}
                  value={rpe[r.athleteId] ?? ""}
                  onChange={(e) => saveRpe(r.athleteId, e.target.value === "" ? null : Number(e.target.value))}
                  className={cn(
                    "border-border bg-background h-11 rounded-md border px-2 text-sm",
                    (rpe[r.athleteId] ?? 0) >= 8 && "border-danger text-danger",
                  )}
                >
                  <option value="">{t("training.rpeShort")} —</option>
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                    <option key={n} value={n}>
                      {t("training.rpeShort")} {n} · {t(`training.effort.${n}` as "training.effort.1")}
                    </option>
                  ))}
                </select>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
