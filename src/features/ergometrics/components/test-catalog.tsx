"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Alert, Badge, Card, CardTitle, Table, Td, Th } from "@/components/ui/display";
import { Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { CATEGORIES, UNITS, type ErgoTestInput } from "../schemas";
import { saveErgoTest, setErgoTestArchived } from "../server/actions";
import type { ErgoTest } from "../server/queries";
import type { Target } from "../domain/values";
import { TargetCell } from "./target-cell";

const EMPTY: ErgoTestInput = {
  name_el: "",
  name_en: "",
  category: "swimming",
  unit: "s",
  better: "lower",
  decimals: 2,
  protocol: "",
};

export function TestCatalog({
  tests,
  canEdit,
  ageGroup,
  targets,
}: {
  tests: ErgoTest[];
  canEdit: boolean;
  ageGroup: { id: string; name: string } | null;
  targets: Record<string, Target>;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [form, setForm] = useState<ErgoTestInput>(EMPTY);
  const [error, setError] = useState<string | null>(null);

  const open = (test: ErgoTest | null) => {
    setError(null);
    setEditing(test ? test.id : "new");
    setForm(
      test
        ? {
            name_el: test.name_el,
            name_en: test.name_en,
            category: test.category as ErgoTestInput["category"],
            unit: test.unit,
            better: test.better,
            decimals: test.decimals,
            protocol: test.protocol ?? "",
          }
        : EMPTY,
    );
  };
  const set = <K extends keyof ErgoTestInput>(k: K, v: ErgoTestInput[K]) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <div className="flex flex-col gap-6">
      {canEdit && editing ? (
        <Card>
          <CardTitle>{editing === "new" ? t("ergo.newTest") : t("ergo.editTest")}</CardTitle>
          {error ? <Alert tone="danger">{t(`errors.${error}` as "errors.unexpected")}</Alert> : null}
          <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => {
                const r = await saveErgoTest(editing === "new" ? null : editing, form);
                if (!r.ok) return setError(r.error);
                setEditing(null);
                router.refresh();
              });
            }}
          >
            <Field label={t("ergo.nameEl")} htmlFor="name_el">
              <Input
                id="name_el"
                required
                maxLength={120}
                value={form.name_el}
                onChange={(e) => set("name_el", e.target.value)}
              />
            </Field>
            <Field label={t("ergo.nameEn")} htmlFor="name_en">
              <Input
                id="name_en"
                required
                maxLength={120}
                value={form.name_en}
                onChange={(e) => set("name_en", e.target.value)}
              />
            </Field>
            <Field label={t("ergo.categoryLabel")} htmlFor="category">
              <Select
                id="category"
                value={form.category}
                onChange={(e) => set("category", e.target.value as ErgoTestInput["category"])}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {t(`ergo.category.${c}`)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t("ergo.unitLabel")} htmlFor="unit">
              <Select id="unit" value={form.unit} onChange={(e) => set("unit", e.target.value as ErgoTestInput["unit"])}>
                {UNITS.map((u) => (
                  <option key={u} value={u}>
                    {t(`ergo.unit.${u}`)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t("ergo.betterLabel")} htmlFor="better">
              <Select id="better" value={form.better} onChange={(e) => set("better", e.target.value as "lower" | "higher")}>
                <option value="lower">{t("ergo.lowerBetter")}</option>
                <option value="higher">{t("ergo.higherBetter")}</option>
              </Select>
            </Field>
            <Field label={t("ergo.decimals")} htmlFor="decimals">
              <Select id="decimals" value={form.decimals} onChange={(e) => set("decimals", Number(e.target.value))}>
                {[0, 1, 2, 3].map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t("ergo.protocol")} htmlFor="protocol" className="sm:col-span-2" hint={t("ergo.protocolHint")}>
              <Textarea
                id="protocol"
                rows={3}
                maxLength={2000}
                value={form.protocol}
                onChange={(e) => set("protocol", e.target.value)}
              />
            </Field>
            <div className="flex gap-2 sm:col-span-2">
              <Button type="submit" disabled={pending}>
                {pending ? t("common.saving") : t("common.save")}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setEditing(null)}>
                {t("common.cancel")}
              </Button>
            </div>
          </form>
        </Card>
      ) : canEdit ? (
        <div>
          <Button onClick={() => open(null)}>{t("ergo.newTest")}</Button>
        </div>
      ) : null}

      <Alert tone="info">{t("ergo.healthDataNote")}</Alert>

      <Table>
        <thead>
          <tr>
            <Th className="min-w-64">{t("ergo.test")}</Th>
            <Th>{t("ergo.categoryLabel")}</Th>
            <Th>{t("ergo.unitLabel")}</Th>
            <Th>{t("ergo.betterLabel")}</Th>
            {ageGroup ? <Th>{t("ergo.targetsFor", { group: ageGroup.name })}</Th> : null}
            {canEdit ? <Th>{t("common.actions")}</Th> : null}
          </tr>
        </thead>
        <tbody>
          {tests.map((x) => (
            <tr key={x.id} className={x.archived_at ? "opacity-60" : undefined}>
              <Td>
                <span className="font-medium">{locale === "en" ? x.name_en : x.name_el}</span>
                {x.archived_at ? (
                  <Badge tone="neutral" className="ml-2">
                    {t("ergo.archived")}
                  </Badge>
                ) : null}
                {x.protocol ? <p className="text-muted-foreground mt-0.5 text-xs">{x.protocol}</p> : null}
              </Td>
              <Td>{t(`ergo.category.${x.category}` as "ergo.category.other")}</Td>
              <Td>{t(`ergo.unit.${x.unit}`)}</Td>
              <Td>{x.better === "lower" ? t("ergo.lowerBetter") : t("ergo.higherBetter")}</Td>
              {ageGroup ? (
                <Td>
                  <TargetCell
                    testId={x.id}
                    ageGroupId={ageGroup.id}
                    unit={x.unit}
                    decimals={x.decimals}
                    value={targets[x.id]}
                    canEdit={canEdit && !x.archived_at}
                  />
                </Td>
              ) : null}
              {canEdit ? (
                <Td className="whitespace-nowrap">
                  <Button variant="ghost" size="sm" onClick={() => open(x)}>
                    {t("common.edit")}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={pending}
                    onClick={() =>
                      start(async () => {
                        await setErgoTestArchived(x.id, !x.archived_at);
                        router.refresh();
                      })
                    }
                  >
                    {x.archived_at ? t("ergo.restore") : t("ergo.archive")}
                  </Button>
                </Td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </Table>
    </div>
  );
}
