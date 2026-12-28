"use client";

import { useOptimistic, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Check, ChevronDown, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert, CapToken } from "@/components/ui/display";
import { cn } from "@/lib/utils";
import type { AttendanceStatus } from "../domain/attendance";
import { markAllPresent, recordAttendance } from "../server/actions";

export type AttendanceRow = {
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
 * Poolside attendance by exception: mark who is missing with one tap (✗), then
 * everyone else present in one go. Late and excused are rarer, so on phones they
 * open under the athlete's name; on wider screens all four stay in view.
 * Autosaves, optimistic. The effort (RPE) is asked in the finish step.
 */
export function AttendanceList({ sessionId, rows, canEdit }: { sessionId: string; rows: AttendanceRow[]; canEdit: boolean }) {
  const t = useTranslations();
  const [, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [optimistic, setOptimistic] = useOptimistic(
    rows,
    (state, update: { athleteIds: string[]; status: AttendanceStatus; minutes?: number | null }) =>
      state.map((r) =>
        update.athleteIds.includes(r.athleteId)
          ? { ...r, record: { status: update.status, minutes_late: update.minutes ?? null } }
          : r,
      ),
  );

  const present = optimistic.filter((r) => r.record?.status === "present" || r.record?.status === "late").length;
  const unrecorded = optimistic.filter((r) => !r.record).map((r) => r.athleteId);

  const set = (athleteId: string, status: AttendanceStatus, minutes: number | null = null) =>
    start(async () => {
      setError(null);
      setOptimistic({ athleteIds: [athleteId], status, minutes });
      const r = await recordAttendance({ session_id: sessionId, athlete_id: athleteId, status, minutes_late: minutes });
      if (!r.ok) setError(r.error);
    });
  const setRest = () =>
    start(async () => {
      setError(null);
      setOptimistic({ athleteIds: unrecorded, status: "present" });
      const r = await markAllPresent(sessionId, unrecorded);
      if (!r.ok) setError(r.error);
    });

  if (rows.length === 0) return <p className="text-muted-foreground text-sm">{t("training.noRoster")}</p>;

  const statusButton = (r: AttendanceRow, s: AttendanceStatus) => {
    const active = r.record?.status === s;
    const Icon = s === "present" ? Check : s === "absent" ? X : null;
    return (
      <button
        key={s}
        type="button"
        disabled={!canEdit}
        aria-pressed={active}
        aria-label={t(`attendanceStatus.${s}`)}
        onClick={() => set(r.athleteId, s, s === "late" ? (r.record?.minutes_late ?? null) : null)}
        className={cn(
          "flex h-11 items-center justify-center rounded-md border text-xs font-medium disabled:cursor-not-allowed",
          Icon ? "w-12 sm:w-auto sm:min-w-20 sm:px-2" : "min-w-20 flex-1 px-2 sm:flex-none",
          active ? tone[s] : "border-border bg-background text-foreground hover:bg-surface",
        )}
      >
        {Icon ? (
          <>
            <Icon className="size-5 sm:hidden" aria-hidden />
            <span className="hidden sm:inline">{t(`attendanceStatus.${s}`)}</span>
          </>
        ) : (
          t(`attendanceStatus.${s}`)
        )}
      </button>
    );
  };

  return (
    <div className="flex flex-col gap-3">
      <p className="tabular text-sm font-medium" aria-live="polite">
        {t("training.presentCount", { present, total: rows.length })}
      </p>
      {canEdit && unrecorded.length > 0 ? (
        <div className="flex flex-col gap-2 sm:flex-row-reverse sm:items-center sm:justify-between">
          <Button className="max-sm:h-12" onClick={setRest}>
            <Check aria-hidden />
            {unrecorded.length === rows.length
              ? t("training.markAllPresent")
              : t("training.markRestPresent", { count: unrecorded.length })}
          </Button>
          <p className="text-muted-foreground text-xs">
            {t("training.attendanceHint")} <span className="sm:hidden">{t("training.attendanceHintName")}</span>
          </p>
        </div>
      ) : null}
      {error ? <Alert tone="danger">{t(`errors.${error}` as "errors.unexpected")}</Alert> : null}
      <ul className="divide-border border-border flex flex-col divide-y rounded-md border">
        {optimistic.map((r) => {
          const status = r.record?.status;
          const isOpen = openId === r.athleteId;
          const note =
            status === "late"
              ? r.record?.minutes_late
                ? t("training.lateMinutes", { minutes: r.record.minutes_late })
                : t("attendanceStatus.late")
              : status === "excused"
                ? t("attendanceStatus.excused")
                : null;
          const name = (
            <>
              <CapToken number={r.cap} goalkeeper={r.position === "goalkeeper"} />
              <span className="min-w-0 flex-1">
                <span className="block leading-tight font-medium break-words">{r.name}</span>
                {note ? (
                  <span className={cn("block text-xs sm:hidden", status === "late" ? "text-warning" : "text-info")}>{note}</span>
                ) : null}
              </span>
            </>
          );
          return (
            <li key={r.athleteId}>
              <div
                role="group"
                aria-label={r.name}
                className="flex flex-wrap items-center gap-x-1.5 gap-y-2 px-2 py-1.5 sm:flex-nowrap sm:p-3"
              >
                <div className="hidden min-w-0 flex-1 items-center gap-3 sm:flex">{name}</div>
                <button
                  type="button"
                  disabled={!canEdit}
                  aria-expanded={isOpen}
                  aria-label={t("training.moreFor", { name: r.name })}
                  onClick={() => setOpenId(isOpen ? null : r.athleteId)}
                  className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 text-left text-[15px] sm:hidden"
                >
                  {name}
                  {canEdit ? (
                    <ChevronDown
                      className={cn("text-muted-foreground size-4 shrink-0 transition-transform", isOpen && "rotate-180")}
                      aria-hidden
                    />
                  ) : null}
                </button>
                {statusButton(r, "present")}
                {statusButton(r, "absent")}
                <div className={cn("w-full gap-1.5 pb-1 sm:flex sm:w-auto sm:pb-0", isOpen ? "flex" : "hidden")}>
                  {statusButton(r, "late")}
                  {statusButton(r, "excused")}
                  {status === "late" && canEdit ? (
                    <input
                      type="number"
                      min={1}
                      max={240}
                      inputMode="numeric"
                      aria-label={t("training.minutesLate")}
                      placeholder={t("training.minutesShort")}
                      defaultValue={r.record?.minutes_late ?? ""}
                      onBlur={(e) => {
                        const n = e.target.value === "" ? null : Number(e.target.value);
                        if (n !== r.record?.minutes_late) set(r.athleteId, "late", n);
                      }}
                      className="border-border bg-background h-11 w-24 rounded-md border px-2 text-sm"
                    />
                  ) : null}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
