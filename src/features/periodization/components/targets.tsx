"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Trash2, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/display";
import { Field, Input, Select } from "@/components/ui/form-controls";
import { addTarget, deleteTarget, generatePlan } from "../server/actions";

type Option = { id: string; name: string };

/** Add-target form; the track defaults to the team's own age group. */
export function TargetForm({ tracks, defaultTrack }: { tracks: Option[]; defaultTrack: string }) {
  const t = useTranslations();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const fe = (k: string) => (fieldErrors[k]?.[0] ? t(`errors.${fieldErrors[k][0]}` as "errors.invalid") : undefined);

  return (
    <form
      className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6"
      action={(fd) =>
        start(async () => {
          setError(null);
          setFieldErrors({});
          const r = await addTarget({
            age_group_id: String(fd.get("age_group_id")),
            title: String(fd.get("title") ?? ""),
            kind: String(fd.get("kind")) as "championship",
            priority: String(fd.get("priority")) as "A",
            starts_on: String(fd.get("starts_on") ?? ""),
            ends_on: String(fd.get("ends_on") || fd.get("starts_on") || ""),
            notes: String(fd.get("notes") ?? ""),
          });
          if (!r.ok) {
            setError(r.error);
            setFieldErrors(r.fieldErrors ?? {});
            return;
          }
          (document.getElementById("target-form-title") as HTMLInputElement | null)?.focus();
          router.refresh();
        })
      }
    >
      <Field label={t("periodization.track")} htmlFor="target-track">
        <Select id="target-track" name="age_group_id" defaultValue={defaultTrack}>
          {tracks.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t("periodization.targetTitle")} htmlFor="target-form-title" error={fe("title")} className="lg:col-span-2">
        <Input id="target-form-title" name="title" required maxLength={120} />
      </Field>
      <Field label={t("periodization.kind")} htmlFor="target-kind">
        <Select id="target-kind" name="kind" defaultValue="championship">
          {(["championship", "tournament", "friendly", "camp", "other"] as const).map((k) => (
            <option key={k} value={k}>
              {t(`periodization.kinds.${k}`)}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t("periodization.priority")} htmlFor="target-priority" className="lg:col-span-2">
        <Select id="target-priority" name="priority" defaultValue="A">
          {(["A", "B", "C"] as const).map((k) => (
            <option key={k} value={k}>
              {t(`periodization.priorities.${k}`)}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t("periodization.startsOn")} htmlFor="target-start" error={fe("starts_on")}>
        <Input id="target-start" name="starts_on" type="date" required />
      </Field>
      <Field label={t("periodization.endsOn")} htmlFor="target-end" error={fe("ends_on")}>
        <Input id="target-end" name="ends_on" type="date" />
      </Field>
      <Field label={t("periodization.notes")} htmlFor="target-notes" className="lg:col-span-3">
        <Input id="target-notes" name="notes" maxLength={1000} />
      </Field>
      <div className="flex items-end">
        <Button type="submit" disabled={pending}>
          {t("periodization.addTarget")}
        </Button>
      </div>
      {error ? (
        <div className="sm:col-span-2 lg:col-span-6">
          <Alert tone="danger">{t(`errors.${error}` as "errors.unexpected")}</Alert>
        </div>
      ) : null}
      <p className="text-muted-foreground text-xs sm:col-span-2 lg:col-span-6">{t("periodization.priorityHint")}</p>
    </form>
  );
}

export function DeleteTargetButton({ id, label }: { id: string; label: string }) {
  const t = useTranslations();
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      variant="ghost"
      size="icon"
      className="size-8"
      disabled={pending}
      aria-label={`${t("periodization.delete")}: ${label}`}
      onClick={() => {
        if (!window.confirm(`${t("periodization.confirmDelete")} ${label}`)) return;
        start(async () => {
          await deleteTarget(id);
          router.refresh();
        });
      }}
    >
      <Trash2 />
    </Button>
  );
}

export function GeneratePlanButton() {
  const t = useTranslations();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await generatePlan();
            setMessage(
              r.ok
                ? { tone: "success", text: t("periodization.generated", { count: r.data.weeks }) }
                : { tone: "danger", text: t(`errors.${r.error}` as "errors.unexpected") },
            );
            router.refresh();
          })
        }
      >
        <Wand2 />
        {t("periodization.generate")}
      </Button>
      <p className="text-muted-foreground text-xs">{t("periodization.generateHint")}</p>
      {message ? <Alert tone={message.tone}>{message.text}</Alert> : null}
    </div>
  );
}
