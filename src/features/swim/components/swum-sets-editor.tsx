"use client";

import { useRef, useState, useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/display";
import { Input, Select } from "@/components/ui/form-controls";
import { useLeaveGuard } from "@/components/ui/leave-guard";
import { ZONE_COLORS } from "@/features/periodization/components/display";
import {
  formatSet,
  parseSets,
  setMetres,
  SWIM_VARIANTS,
  SWIM_ZONES,
  swumSetSchema,
  totalMetres,
  type SwimZone,
  type SwumSet,
} from "../domain/swum";
import { saveSwumSets } from "../server/actions";

/** Number fields stay text while typing, so they can be cleared and retyped. */
type Row = { key: number; rounds: string; reps: string; distance: string; zone: SwimZone | null; variant: SwumSet["variant"] };

const toRow = (s: SwumSet, key: number): Row => ({
  key,
  rounds: String(s.rounds),
  reps: String(s.reps),
  distance: String(s.distance),
  zone: s.zone,
  variant: s.variant,
});
const toSet = (r: Row): SwumSet | null => {
  const p = swumSetSchema.safeParse({
    rounds: Number(r.rounds || 1),
    reps: Number(r.reps),
    distance: Number(r.distance),
    zone: r.zone,
    variant: r.variant,
  });
  return p.success ? p.data : null;
};
const isBlank = (r: Row) => !r.reps && !r.distance;

/** Swum sets of a session: typed as text ("5x200, 3x4x100") or set by set. */
export function SwumSetsEditor({
  sessionId,
  initialSets,
  zoneNames,
  canEdit,
  planned,
}: {
  sessionId: string;
  initialSets: SwumSet[];
  zoneNames: Partial<Record<SwimZone, string>>;
  canEdit: boolean;
  /** the session has not started yet */
  planned: boolean;
}) {
  const t = useTranslations("swim");
  const tc = useTranslations();
  const format = useFormatter();
  const [pending, start] = useTransition();
  const nextKey = useRef(initialSets.length);
  const [rows, setRows] = useState<Row[]>(() => initialSets.map(toRow));
  const [text, setText] = useState("");
  const [unread, setUnread] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const filled = rows.filter((r) => !isBlank(r));
  const sets = filled.map(toSet);
  const valid = sets.every((s) => s !== null);
  const total = totalMetres(sets.filter((s) => s !== null));

  const change = (next: Row[]) => {
    setRows(next);
    setDirty(true);
    setMessage(null);
  };
  const patch = (key: number, p: Partial<Row>) => change(rows.map((r) => (r.key === key ? { ...r, ...p } : r)));

  const addFromText = () => {
    const { sets: read, rest } = parseSets(text);
    if (read.length) change([...filled, ...read.map((s) => toRow(s, nextKey.current++))]);
    setText(rest);
    setUnread(rest || !read.length ? rest || text : null);
  };
  const addRow = () => {
    const last = rows.at(-1);
    change([
      ...rows,
      { key: nextKey.current++, rounds: "1", reps: "", distance: "", zone: last?.zone ?? null, variant: last?.variant ?? "free" },
    ]);
  };

  const save = async () => {
    const r = await saveSwumSets(sessionId, sets as SwumSet[]);
    if (r.ok) {
      setRows(filled);
      setDirty(false);
    }
    return r;
  };
  const canSave = valid && !text.trim();
  const leaveGuard = useLeaveGuard({
    when: (dirty || Boolean(text.trim())) && canEdit,
    onSave: canSave ? async () => (await save()).ok : undefined,
  });

  const metres = (n: number) => t("metres", { value: format.number(n) });

  if (!canEdit) {
    return (
      <div className="flex flex-col gap-2 text-sm">
        <ul className="flex flex-col gap-1.5">
          {initialSets.map((s, i) => (
            <li key={i} className="flex items-center gap-2">
              <ZoneDot zone={s.zone} />
              <span className="tabular font-medium">{formatSet(s)}</span>
              <span className="text-muted-foreground">
                {[s.zone, tc(`periodization.swim.variant.${s.variant}`)].filter(Boolean).join(" · ")}
              </span>
            </li>
          ))}
        </ul>
        <p className="font-semibold">{t("total", { metres: metres(totalMetres(initialSets)) })}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {leaveGuard}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="swim-text" className="text-sm font-medium">
          {t("quickLabel")}
        </label>
        <div className="flex gap-2">
          <Input
            id="swim-text"
            value={text}
            placeholder={t("quickPlaceholder")}
            autoComplete="off"
            autoCapitalize="none"
            aria-describedby="swim-text-hint"
            onChange={(e) => {
              setText(e.target.value);
              setUnread(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addFromText();
              }
            }}
          />
          <Button type="button" variant="secondary" className="shrink-0" disabled={!text.trim()} onClick={addFromText}>
            {tc("common.add")}
          </Button>
        </div>
        <p id="swim-text-hint" className={unread ? "text-danger text-xs" : "text-muted-foreground text-xs"} aria-live="polite">
          {unread ? t("unread", { text: unread }) : t("quickHint")}
        </p>
      </div>

      {rows.length > 0 ? (
        <ul className="divide-border border-border flex flex-col divide-y border-y">
          {rows.map((r, i) => {
            const s = toSet(r);
            const bad = !isBlank(r) && !s;
            return (
              <li key={r.key} className="flex flex-col gap-2 py-3" aria-label={t("setN", { n: i + 1 })}>
                <div className="flex items-end gap-1.5">
                  <NumberField label={t("rounds")} value={r.rounds} max={20} onChange={(v) => patch(r.key, { rounds: v })} />
                  <Times />
                  <NumberField
                    label={t("reps")}
                    value={r.reps}
                    max={100}
                    invalid={bad}
                    onChange={(v) => patch(r.key, { reps: v })}
                  />
                  <Times />
                  <NumberField
                    label={t("distance")}
                    value={r.distance}
                    max={2000}
                    invalid={bad}
                    onChange={(v) => patch(r.key, { distance: v })}
                  />
                  <span className="tabular ml-auto pb-2.5 text-sm font-semibold whitespace-nowrap">
                    {s ? metres(setMetres(s)) : "—"}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={t("removeSet", { n: i + 1 })}
                    onClick={() => change(rows.filter((x) => x.key !== r.key))}
                  >
                    <Trash2 aria-hidden />
                  </Button>
                </div>
                <div className="flex items-center gap-2">
                  <ZoneDot zone={r.zone} />
                  <Select
                    aria-label={t("zone")}
                    value={r.zone ?? ""}
                    onChange={(e) => patch(r.key, { zone: (e.target.value || null) as SwimZone | null })}
                    className="min-w-0 flex-1"
                  >
                    <option value="">{t("noZone")}</option>
                    {SWIM_ZONES.map((z) => (
                      <option key={z} value={z}>
                        {zoneNames[z] ? `${z} · ${zoneNames[z]}` : z}
                      </option>
                    ))}
                  </Select>
                  <Select
                    aria-label={t("variant")}
                    value={r.variant}
                    onChange={(e) => patch(r.key, { variant: e.target.value as SwumSet["variant"] })}
                    className="min-w-0 flex-1"
                  >
                    {SWIM_VARIANTS.map((v) => (
                      <option key={v} value={v}>
                        {tc(`periodization.swim.variant.${v}`)}
                      </option>
                    ))}
                  </Select>
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button type="button" variant="ghost" size="sm" onClick={addRow}>
          <Plus aria-hidden /> {t("addSet")}
        </Button>
        <p className="text-base font-semibold" aria-live="polite">
          {t(planned ? "totalPlanned" : "total", { metres: metres(total) })}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button
          disabled={pending || !dirty || !canSave}
          onClick={() =>
            start(async () => {
              const r = await save();
              setMessage(
                r.ok
                  ? { ok: true, text: t("saved", { metres: metres(r.data.metres) }) }
                  : { ok: false, text: tc(`errors.${r.error}` as "errors.unexpected") },
              );
            })
          }
        >
          {pending ? tc("common.saving") : tc("common.save")}
        </Button>
        {!valid ? <span className="text-danger text-xs">{t("invalid")}</span> : null}
      </div>
      {message ? <Alert tone={message.ok ? "success" : "danger"}>{message.text}</Alert> : null}
    </div>
  );
}

const Times = () => (
  <span className="text-muted-foreground pb-2.5" aria-hidden>
    ×
  </span>
);

function ZoneDot({ zone }: { zone: SwimZone | null }) {
  return (
    <span
      className="inline-block size-2.5 shrink-0 rounded-full"
      style={{ background: zone ? ZONE_COLORS[Number(zone[1]) - 1] : "var(--zone-none)" }}
      aria-hidden
    />
  );
}

function NumberField({
  label,
  value,
  max,
  invalid,
  onChange,
}: {
  label: string;
  value: string;
  max: number;
  invalid?: boolean;
  onChange: (v: string) => void;
}) {
  return (
    <label className="text-muted-foreground flex w-16 min-w-0 flex-col gap-1 text-[11px]">
      {label}
      <Input
        type="text"
        inputMode="numeric"
        value={value}
        maxLength={String(max).length}
        aria-invalid={invalid || undefined}
        onFocus={(e) => e.target.select()}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, ""))}
        className={invalid ? "tabular border-danger text-center" : "tabular text-center"}
      />
    </label>
  );
}
