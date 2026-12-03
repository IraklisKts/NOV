"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatValue, parseValue, type Target, type Unit } from "../domain/values";
import { saveErgoTarget } from "../server/actions";

const toInput = (v: number | null | undefined, unit: Unit, decimals: number) =>
  v == null ? "" : formatValue(v, unit, decimals, "en").replace(/,/g, "");

/** Target and minimum of one test for the team's age group (inline editor). */
export function TargetCell({
  testId,
  ageGroupId,
  unit,
  decimals,
  value,
  canEdit,
}: {
  testId: string;
  ageGroupId: string;
  unit: Unit;
  decimals: number;
  value: Target | undefined;
  canEdit: boolean;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [target, setTarget] = useState(toInput(value?.target, unit, decimals));
  const [basic, setBasic] = useState(toInput(value?.basic, unit, decimals));
  const [state, setState] = useState<"idle" | "saved" | string>("idle");

  if (!canEdit) {
    return value ? (
      <span className="tabular text-sm">
        {formatValue(value.target, unit, decimals, locale)}
        {value.basic != null ? (
          <span className="text-muted-foreground"> / {formatValue(value.basic, unit, decimals, locale)}</span>
        ) : null}
      </span>
    ) : (
      <span className="text-muted-foreground">—</span>
    );
  }

  const tv = parseValue(target, unit);
  const bv = parseValue(basic, unit);
  const invalid = Number.isNaN(tv) || Number.isNaN(bv) || (tv == null && bv != null);
  // Compare numbers, not text: "51" and "51.0" are the same target.
  const changed = invalid || (tv ?? null) !== (value?.target ?? null) || (bv ?? null) !== (value?.basic ?? null);

  return (
    <form
      className="flex flex-wrap items-center gap-1"
      onSubmit={(e) => {
        e.preventDefault();
        if (invalid) return;
        start(async () => {
          const r = await saveErgoTarget(testId, ageGroupId, tv, bv);
          setState(r.ok ? "saved" : r.error);
          if (r.ok) router.refresh();
        });
      }}
    >
      <input
        aria-label={t("ergo.targetValue")}
        placeholder={t("ergo.targetShort")}
        inputMode="decimal"
        value={target}
        onChange={(e) => {
          setTarget(e.target.value);
          setState("idle");
        }}
        className={cn(
          "border-border bg-background tabular h-8 w-20 rounded-md border px-2 text-right text-sm",
          Number.isNaN(tv) && "border-danger",
        )}
      />
      <input
        aria-label={t("ergo.basicValue")}
        placeholder={t("ergo.basicShort")}
        inputMode="decimal"
        value={basic}
        onChange={(e) => {
          setBasic(e.target.value);
          setState("idle");
        }}
        className={cn(
          "border-border bg-background tabular h-8 w-20 rounded-md border px-2 text-right text-sm",
          Number.isNaN(bv) && "border-danger",
        )}
      />
      {changed ? (
        <Button type="submit" size="sm" variant="secondary" disabled={pending || invalid}>
          {t("common.save")}
        </Button>
      ) : state === "saved" ? (
        <span role="status" className="text-success inline-flex items-center gap-1 text-xs">
          <Check className="size-4" aria-hidden /> {t("common.saved")}
        </span>
      ) : null}
      {state !== "idle" && state !== "saved" ? (
        <span className="text-danger w-full text-xs" role="alert">
          {t(`errors.${state}` as "errors.unexpected")}
        </span>
      ) : null}
    </form>
  );
}
