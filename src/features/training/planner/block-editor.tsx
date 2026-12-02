"use client";

import { useTranslations } from "next-intl";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/form-controls";
import { totalMinutes, type Block } from "./schemas";

export type DrillOption = { id: string; name: string; duration_minutes: number | null };

/** Ordered list of timed blocks; controlled by the parent. */
export function BlockEditor({
  blocks,
  onChange,
  drills,
  readOnly = false,
  sessionMinutes,
}: {
  blocks: Block[];
  onChange: (blocks: Block[]) => void;
  drills: DrillOption[];
  readOnly?: boolean;
  sessionMinutes?: number;
}) {
  const t = useTranslations("planner");
  const total = totalMinutes(blocks);
  const update = (i: number, patch: Partial<Block>) => onChange(blocks.map((b, j) => (j === i ? { ...b, ...patch } : b)));
  const move = (i: number, dir: -1 | 1) => {
    const next = [...blocks];
    const [b] = next.splice(i, 1);
    next.splice(i + dir, 0, b);
    onChange(next);
  };

  return (
    <div className="flex flex-col gap-3">
      {blocks.length === 0 ? <p className="text-muted-foreground text-sm">{t("empty")}</p> : null}
      <ol className="flex flex-col gap-2">
        {blocks.map((b, i) => (
          <li key={i} className="border-border flex flex-col gap-2 rounded-md border p-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="tabular text-muted-foreground w-6 text-sm">{i + 1}.</span>
              <Input
                aria-label={`${t("blockTitle")} ${i + 1}`}
                value={b.title}
                maxLength={120}
                disabled={readOnly}
                onChange={(e) => update(i, { title: e.target.value })}
                className="min-w-40 flex-1"
              />
              <Input
                aria-label={`${t("minutes")} ${i + 1}`}
                type="number"
                inputMode="numeric"
                min={1}
                max={180}
                value={Number.isFinite(b.minutes) ? b.minutes : ""}
                disabled={readOnly}
                onChange={(e) => update(i, { minutes: e.target.value === "" ? NaN : Number(e.target.value) })}
                className="tabular w-20"
              />
              {!readOnly ? (
                <div className="flex">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={t("moveUp")}
                    disabled={i === 0}
                    onClick={() => move(i, -1)}
                  >
                    <ArrowUp />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={t("moveDown")}
                    disabled={i === blocks.length - 1}
                    onClick={() => move(i, 1)}
                  >
                    <ArrowDown />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={t("removeBlock")}
                    onClick={() => onChange(blocks.filter((_, j) => j !== i))}
                  >
                    <X />
                  </Button>
                </div>
              ) : null}
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <Select
                aria-label={`${t("drill")} ${i + 1}`}
                value={b.drill_id ?? ""}
                disabled={readOnly}
                onChange={(e) => {
                  const drill = drills.find((d) => d.id === e.target.value);
                  update(i, {
                    drill_id: drill?.id ?? null,
                    ...(drill && !b.title.trim() ? { title: drill.name } : {}),
                  });
                }}
              >
                <option value="">{t("noDrill")}</option>
                {drills.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>
              <Textarea
                aria-label={`${t("notes")} ${i + 1}`}
                placeholder={t("notes")}
                value={b.notes ?? ""}
                maxLength={2000}
                disabled={readOnly}
                onChange={(e) => update(i, { notes: e.target.value })}
                className="min-h-10"
              />
            </div>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {!readOnly ? (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => onChange([...blocks, { title: "", minutes: 10, drill_id: null, notes: null }])}
          >
            <Plus aria-hidden /> {t("addBlock")}
          </Button>
        ) : (
          <span />
        )}
        <p className="tabular text-sm">
          {t("total", { minutes: total })}
          {sessionMinutes ? (
            <span className="text-muted-foreground"> · {t("sessionLength", { minutes: sessionMinutes })}</span>
          ) : null}
        </p>
      </div>
      {sessionMinutes && total > sessionMinutes ? (
        <p className="text-warning text-sm" role="status">
          {t("overLength", { minutes: total - sessionMinutes })}
        </p>
      ) : null}
    </div>
  );
}
