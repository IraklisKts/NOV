"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Copy, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/form-controls";
import { cn } from "@/lib/utils";
import { copyWeek, rateSession } from "../server/actions";

/** 1–5 stars: the coach's own view of how the session went (team level). */
export function SessionRating({ sessionId, rating, canEdit }: { sessionId: string; rating: number | null; canEdit: boolean }) {
  const t = useTranslations("training");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [value, setValue] = useState(rating);
  const set = (v: number | null) =>
    start(async () => {
      const prev = value;
      setValue(v);
      const r = await rateSession(sessionId, v);
      if (!r.ok) setValue(prev);
      else router.refresh();
    });
  return (
    <div className="flex items-center gap-2">
      <div role="radiogroup" aria-label={t("rating")} className="flex">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={t("ratingValue", { n })}
            title={t(`ratingLabels.${n}` as "ratingLabels.1")}
            disabled={!canEdit || pending}
            onClick={() => set(value === n ? null : n)}
            className="rounded p-1 disabled:cursor-default max-lg:p-2.5"
          >
            <Star className={cn("size-6", value != null && n <= value ? "fill-warning text-warning" : "text-muted-foreground")} />
          </button>
        ))}
      </div>
      <span className="text-muted-foreground text-sm">
        {value ? t(`ratingLabels.${value}` as "ratingLabels.1") : t("notRated")}
      </span>
    </div>
  );
}

/** Copies this week's sessions (and plans) to one of the following weeks. */
export function CopyWeekButton({ monday, targets }: { monday: string; targets: { value: string; label: string }[] }) {
  const t = useTranslations("training");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState(targets[0]?.value ?? "");
  const [msg, setMsg] = useState<string | null>(null);
  if (!open)
    return (
      <Button variant="secondary" onClick={() => setOpen(true)}>
        <Copy aria-hidden /> {t("copyWeek")}
      </Button>
    );
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select aria-label={t("copyTo")} value={target} onChange={(e) => setTarget(e.target.value)} className="h-10 w-56">
        {targets.map((x) => (
          <option key={x.value} value={x.value}>
            {x.label}
          </option>
        ))}
      </Select>
      <Button
        disabled={pending || !target}
        onClick={() =>
          start(async () => {
            const r = await copyWeek(monday, target);
            if (!r.ok) return setMsg(t("copyFailed"));
            setMsg(t("copied", { count: r.data.count }));
            router.refresh();
          })
        }
      >
        {t("copy")}
      </Button>
      <Button variant="ghost" onClick={() => setOpen(false)}>
        ✕
      </Button>
      {msg ? (
        <span role="status" className="text-sm">
          {msg}
        </span>
      ) : null}
    </div>
  );
}
