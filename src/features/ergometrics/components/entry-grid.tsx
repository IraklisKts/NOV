"use client";

import { useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Check, Loader2, AlertCircle, Trophy } from "lucide-react";
import { CapToken } from "@/components/ui/display";
import { cn } from "@/lib/utils";
import {
  bestOf,
  formatValue,
  improvement,
  parseValue,
  rank,
  targetLevel,
  type Better,
  type Target,
  type Unit,
} from "../domain/values";
import { LEVEL_TINT } from "./level-legend";
import { saveErgoResult } from "../server/actions";

export type GridTest = { id: string; name: string; unit: Unit; better: Better; decimals: number };
export type GridAthlete = { id: string; name: string; cap: number | null; position: string };
type CellState = "idle" | "saving" | "saved" | "error" | "invalid";

const key = (athleteId: string, testId: string) => `${athleteId}:${testId}`;

/**
 * Poolside entry grid: athletes × tests. Type a value and press Enter to save
 * and jump to the next athlete (column-wise entry, the way a test is run).
 * Each cell autosaves; clearing a cell deletes the value.
 */
export function EntryGrid({
  sessionId,
  tests,
  athletes,
  initial,
  previous,
  priorBest,
  targets = {},
  canEdit,
}: {
  sessionId: string;
  tests: GridTest[];
  athletes: GridAthlete[];
  initial: Record<string, number>;
  /** last value before this session, per athlete:test */
  previous: Record<string, number>;
  /** best value before this session, per athlete:test */
  priorBest: Record<string, number>;
  /** club standard per test for the team's age group */
  targets?: Record<string, Target>;
  canEdit: boolean;
}) {
  const t = useTranslations("ergo");
  const locale = useLocale();
  const [saved, setSaved] = useState<Record<string, number>>(initial);
  const [draft, setDraft] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      Object.entries(initial).map(([k, v]) => {
        const test = tests.find((x) => x.id === k.split(":")[1]);
        return [k, test ? formatValue(v, test.unit, test.decimals, "en").replace(/,/g, "") : String(v)];
      }),
    ),
  );
  const [status, setStatus] = useState<Record<string, CellState>>({});
  const grid = useRef<HTMLTableElement>(null);

  const focusCell = (row: number, col: number) => {
    const el = grid.current?.querySelector<HTMLInputElement>(`[data-cell="${row}-${col}"]`);
    if (el) {
      el.focus();
      el.select();
    }
  };

  const commit = async (athleteId: string, test: GridTest) => {
    const k = key(athleteId, test.id);
    const raw = draft[k] ?? "";
    const value = parseValue(raw, test.unit);
    if (value != null && Number.isNaN(value)) {
      setStatus((s) => ({ ...s, [k]: "invalid" }));
      return;
    }
    if ((value ?? null) === (saved[k] ?? null)) {
      setStatus((s) => (s[k] === "invalid" ? { ...s, [k]: "idle" } : s));
      return;
    }
    setStatus((s) => ({ ...s, [k]: "saving" }));
    const r = await saveErgoResult({ session_id: sessionId, test_id: test.id, athlete_id: athleteId, value });
    if (!r.ok) {
      setStatus((s) => ({ ...s, [k]: "error" }));
      return;
    }
    setSaved((s) => {
      const next = { ...s };
      if (value == null) delete next[k];
      else next[k] = value;
      return next;
    });
    setStatus((s) => ({ ...s, [k]: "saved" }));
  };

  // Rank and best of this session per test (from saved values).
  const ranks: Record<string, number> = {};
  const sessionBest: Record<string, number | null> = {};
  for (const test of tests) {
    const rows = athletes.flatMap((a) => {
      const v = saved[key(a.id, test.id)];
      return v == null ? [] : [{ athleteId: a.id, value: v }];
    });
    sessionBest[test.id] = bestOf(
      rows.map((r) => r.value),
      test.better,
    );
    for (const r of rank(rows, test.better)) ranks[key(r.athleteId, test.id)] = r.rank;
  }

  if (athletes.length === 0) return <p className="text-muted-foreground text-sm">{t("noRoster")}</p>;

  return (
    <div className="border-border overflow-x-auto rounded-md border">
      <table ref={grid} className="w-full border-collapse text-sm">
        <thead className="bg-surface sticky top-0 z-10">
          <tr>
            <th className="bg-surface sticky left-0 z-20 min-w-44 p-2 text-left text-xs font-medium">{t("athlete")}</th>
            {tests.map((test) => (
              <th key={test.id} className="min-w-36 p-2 text-left text-xs font-medium">
                <span className="block">{test.name}</span>
                <span className="text-muted-foreground font-normal">
                  {t(`unit.${test.unit}`)} · {test.better === "lower" ? t("lowerBetter") : t("higherBetter")}
                </span>
                {targets[test.id] ? (
                  <span className="text-success block font-normal">
                    {t("targetShort")} {formatValue(targets[test.id].target, test.unit, test.decimals, locale)}
                    {targets[test.id].basic != null
                      ? ` · ${t("basicShort")} ${formatValue(targets[test.id].basic, test.unit, test.decimals, locale)}`
                      : ""}
                  </span>
                ) : null}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {athletes.map((a, row) => (
            <tr key={a.id} className="border-border border-t">
              <th scope="row" className="bg-background sticky left-0 z-10 p-2 text-left font-medium">
                <span className="flex items-center gap-2">
                  <CapToken number={a.cap} goalkeeper={a.position === "goalkeeper"} />
                  <span className="truncate">{a.name}</span>
                </span>
              </th>
              {tests.map((test, col) => {
                const k = key(a.id, test.id);
                const value = saved[k];
                const prev = previous[k];
                const pb = priorBest[k];
                const st = status[k] ?? "idle";
                const delta = value != null && prev != null ? improvement(value, prev, test.better, test.decimals) : null;
                const isPb = value != null && (pb == null ? false : improvement(value, pb, test.better, test.decimals) > 0);
                const isSessionBest = value != null && value === sessionBest[test.id] && (ranks[k] ?? 0) === 1;
                const level = value != null ? targetLevel(value, targets[test.id], test.better) : null;
                return (
                  <td key={test.id} className={cn("p-1.5 align-top", level && LEVEL_TINT[level])} data-level={level ?? undefined}>
                    <div className="flex items-center gap-1">
                      <input
                        data-cell={`${row}-${col}`}
                        inputMode="decimal"
                        autoComplete="off"
                        disabled={!canEdit}
                        aria-label={`${a.name} – ${test.name}`}
                        aria-invalid={st === "invalid" || undefined}
                        placeholder={test.unit === "s" ? t("timePlaceholder") : ""}
                        value={draft[k] ?? ""}
                        onChange={(e) => {
                          const v = e.target.value;
                          setDraft((d) => ({ ...d, [k]: v }));
                          if (st !== "idle") setStatus((s) => ({ ...s, [k]: "idle" }));
                        }}
                        onBlur={() => void commit(a.id, test)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === "ArrowDown") {
                            e.preventDefault();
                            focusCell(row + 1 < athletes.length ? row + 1 : 0, row + 1 < athletes.length ? col : col + 1);
                          } else if (e.key === "ArrowUp") {
                            e.preventDefault();
                            focusCell(Math.max(0, row - 1), col);
                          } else if (e.key === "Escape") {
                            const v = saved[k];
                            setDraft((d) => ({
                              ...d,
                              [k]: v == null ? "" : formatValue(v, test.unit, test.decimals, "en").replace(/,/g, ""),
                            }));
                          }
                        }}
                        className={cn(
                          "border-border bg-background tabular h-9 w-24 rounded-md border px-2 text-right max-lg:h-11",
                          "focus:ring-primary focus:ring-2 focus:outline-none disabled:opacity-70",
                          (st === "invalid" || st === "error") && "border-danger",
                          isSessionBest && "border-success",
                        )}
                      />
                      <span className="flex w-4 justify-center" aria-live="polite">
                        {st === "saving" ? (
                          <Loader2 className="text-muted-foreground size-3.5 animate-spin" aria-label={t("saving")} />
                        ) : st === "saved" ? (
                          <Check className="text-success size-3.5" aria-label={t("savedCell")} />
                        ) : st === "invalid" || st === "error" ? (
                          <AlertCircle
                            className="text-danger size-3.5"
                            aria-label={st === "invalid" ? t("invalidValue") : t("saveError")}
                          />
                        ) : null}
                      </span>
                    </div>
                    <div className="text-muted-foreground mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px]">
                      {prev != null ? (
                        <span title={t("previous")}>
                          {t("prevShort")} {formatValue(prev, test.unit, test.decimals, locale)}
                        </span>
                      ) : null}
                      {delta != null && delta !== 0 ? (
                        <span className={cn("tabular font-medium", delta > 0 ? "text-success" : "text-danger")}>
                          {delta > 0 ? "▲" : "▼"}{" "}
                          {formatValue(Math.abs(delta), test.unit === "s" ? "s" : test.unit, test.decimals, locale)}
                        </span>
                      ) : null}
                      {isPb ? (
                        <span className="text-warning inline-flex items-center gap-0.5 font-semibold" title={t("personalBest")}>
                          <Trophy className="size-3" aria-hidden /> {t("pbShort")}
                        </span>
                      ) : null}
                      {ranks[k] ? <span className="tabular">#{ranks[k]}</span> : null}
                    </div>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
