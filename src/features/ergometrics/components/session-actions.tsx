"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/display";
import { Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { addSessionTest, deleteErgoSession, updateErgoSession } from "../server/actions";

export function SessionDetailsForm({
  id,
  title,
  notes,
  testDate,
}: {
  id: string;
  title: string | null;
  notes: string | null;
  testDate: string;
}) {
  const t = useTranslations();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [v, setV] = useState({ title: title ?? "", notes: notes ?? "", test_date: testDate });
  const [msg, setMsg] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  return (
    <form
      className="grid gap-3 sm:grid-cols-[10rem_1fr]"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await updateErgoSession(id, v);
          setMsg(
            r.ok
              ? { tone: "success", text: t("common.saved") }
              : { tone: "danger", text: t(`errors.${r.error}` as "errors.unexpected") },
          );
          if (r.ok) router.refresh();
        });
      }}
    >
      <Field label={t("common.date")} htmlFor="s_date">
        <Input id="s_date" type="date" required value={v.test_date} onChange={(e) => setV({ ...v, test_date: e.target.value })} />
      </Field>
      <Field label={t("ergo.sessionTitle")} htmlFor="s_title">
        <Input id="s_title" maxLength={120} value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} />
      </Field>
      <Field label={t("common.notes")} htmlFor="s_notes" className="sm:col-span-2">
        <Textarea
          id="s_notes"
          rows={2}
          maxLength={2000}
          value={v.notes}
          onChange={(e) => setV({ ...v, notes: e.target.value })}
        />
      </Field>
      <div className="flex items-center gap-3 sm:col-span-2">
        <Button type="submit" variant="secondary" size="sm" disabled={pending}>
          {t("common.save")}
        </Button>
        {msg ? <span className={msg.tone === "success" ? "text-success text-xs" : "text-danger text-xs"}>{msg.text}</span> : null}
      </div>
    </form>
  );
}

export function AddTestToSession({
  sessionId,
  available,
}: {
  sessionId: string;
  available: { id: string; name_el: string; name_en: string }[];
}) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [testId, setTestId] = useState("");
  if (available.length === 0) return null;
  return (
    <div className="flex items-center gap-2">
      <Select
        aria-label={t("ergo.addTest")}
        value={testId}
        onChange={(e) => setTestId(e.target.value)}
        className="h-8 max-w-64 text-xs"
      >
        <option value="">{t("ergo.addTest")}…</option>
        {available.map((x) => (
          <option key={x.id} value={x.id}>
            {locale === "en" ? x.name_en : x.name_el}
          </option>
        ))}
      </Select>
      <Button
        size="sm"
        variant="secondary"
        disabled={!testId || pending}
        onClick={() =>
          start(async () => {
            const r = await addSessionTest(sessionId, testId);
            if (r.ok) {
              setTestId("");
              router.refresh();
            }
          })
        }
      >
        {t("common.add")}
      </Button>
    </div>
  );
}

export function DeleteSessionButton({ id }: { id: string }) {
  const t = useTranslations();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!confirming)
    return (
      <Button variant="outline" size="sm" onClick={() => setConfirming(true)}>
        {t("ergo.deleteSession")}
      </Button>
    );
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm">{t("ergo.deleteConfirm")}</p>
      {error ? <Alert tone="danger">{t(`errors.${error}` as "errors.unexpected")}</Alert> : null}
      <div className="flex gap-2">
        <Button
          variant="danger"
          size="sm"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await deleteErgoSession(id);
              if (r.ok) router.push("/ergometrics");
              else setError(r.error);
            })
          }
        >
          {t("ergo.deleteSession")}
        </Button>
        <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
          {t("common.cancel")}
        </Button>
      </div>
    </div>
  );
}
