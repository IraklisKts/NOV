"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Alert, Card, CardTitle } from "@/components/ui/display";
import { Checkbox, Field, Input, Textarea } from "@/components/ui/form-controls";
import { CATEGORIES } from "../schemas";
import { createErgoSession } from "../server/actions";

type CatalogTest = { id: string; name_el: string; name_en: string; category: string; unit: string };

export function ErgoSessionForm({ tests, today }: { tests: CatalogTest[]; today: string }) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [date, setDate] = useState(today);
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const name = (x: CatalogTest) => (locale === "en" ? x.name_en : x.name_el);

  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  return (
    <form
      className="flex max-w-3xl flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          setError(null);
          const r = await createErgoSession({ test_date: date, title, notes, test_ids: selected });
          if (r.ok) router.push(`/ergometrics/${r.data.id}`);
          else setError(r.fieldErrors?.test_ids ? "ergo.chooseTest" : `errors.${r.error}`);
        });
      }}
    >
      {error ? <Alert tone="danger">{t(error as "errors.unexpected")}</Alert> : null}
      <Card className="grid gap-4 sm:grid-cols-2">
        <Field label={t("common.date")} htmlFor="test_date">
          <Input id="test_date" type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label={t("ergo.sessionTitle")} htmlFor="title" hint={t("ergo.sessionTitleHint")}>
          <Input id="title" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label={t("common.notes")} htmlFor="notes" className="sm:col-span-2">
          <Textarea id="notes" rows={2} maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
      </Card>

      <Card>
        <CardTitle>{t("ergo.chooseTests")}</CardTitle>
        <p className="text-muted-foreground mb-4 text-sm">{t("ergo.chooseTestsHint")}</p>
        <div className="grid gap-5 sm:grid-cols-2">
          {CATEGORIES.map((cat) => {
            const list = tests.filter((x) => x.category === cat);
            if (!list.length) return null;
            return (
              <fieldset key={cat} className="flex flex-col gap-2">
                <legend className="mb-1 text-sm font-semibold">{t(`ergo.category.${cat}`)}</legend>
                {list.map((x) => (
                  <label key={x.id} className="flex items-center gap-2 text-sm">
                    <Checkbox checked={selected.includes(x.id)} onChange={() => toggle(x.id)} />
                    <span>{name(x)}</span>
                    {selected.includes(x.id) ? (
                      <span className="bg-primary text-primary-foreground tabular rounded px-1.5 text-[10px]">
                        {selected.indexOf(x.id) + 1}
                      </span>
                    ) : null}
                  </label>
                ))}
              </fieldset>
            );
          })}
        </div>
      </Card>

      <div className="flex gap-2">
        <Button type="submit" disabled={pending || selected.length === 0}>
          {pending ? t("common.saving") : t("ergo.createSession")}
        </Button>
        <Button type="button" variant="ghost" onClick={() => router.back()}>
          {t("common.cancel")}
        </Button>
      </div>
    </form>
  );
}
