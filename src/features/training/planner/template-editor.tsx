"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/display";
import { Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { BlockEditor, type DrillOption } from "./block-editor";
import { templateSchema, type TemplateInput } from "./schemas";
import { deleteTemplate, saveTemplate } from "./actions";

export function TemplateEditor({
  templateId,
  initial,
  drills,
  canEdit,
}: {
  templateId?: string;
  initial?: TemplateInput;
  drills: DrillOption[];
  canEdit: boolean;
}) {
  const t = useTranslations();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [value, setValue] = useState<TemplateInput>(
    initial ?? { name: "", description: "", visibility: "organization", blocks: [] },
  );
  const [error, setError] = useState<string | null>(null);
  const valid = templateSchema.safeParse(value).success;

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
        <Field label={t("planner.templateName")} htmlFor="tp-name">
          <Input
            id="tp-name"
            value={value.name}
            maxLength={120}
            disabled={!canEdit}
            onChange={(e) => setValue({ ...value, name: e.target.value })}
          />
        </Field>
        <Field label={t("planner.visibility")} htmlFor="tp-vis">
          <Select
            id="tp-vis"
            value={value.visibility}
            disabled={!canEdit}
            onChange={(e) => setValue({ ...value, visibility: e.target.value as "private" | "organization" })}
          >
            <option value="organization">{t("drills.visibilityOrg")}</option>
            <option value="private">{t("drills.visibilityPrivate")}</option>
          </Select>
        </Field>
      </div>
      <Field label={t("planner.description")} htmlFor="tp-desc">
        <Textarea
          id="tp-desc"
          className="min-h-16"
          value={value.description}
          maxLength={2000}
          disabled={!canEdit}
          onChange={(e) => setValue({ ...value, description: e.target.value })}
        />
      </Field>
      <h2 className="text-base font-semibold">{t("planner.blocks")}</h2>
      <BlockEditor
        blocks={value.blocks}
        onChange={(blocks) => setValue({ ...value, blocks })}
        drills={drills}
        readOnly={!canEdit}
      />
      {error ? <Alert tone="danger">{t(`errors.${error}` as "errors.unexpected")}</Alert> : null}
      {canEdit ? (
        <div className="flex flex-wrap gap-2">
          <Button
            disabled={pending || !valid}
            onClick={() =>
              start(async () => {
                setError(null);
                const r = await saveTemplate(templateId ?? null, value);
                if (!r.ok) return setError(r.error);
                router.push("/training/plans");
                router.refresh();
              })
            }
          >
            {pending ? t("common.saving") : templateId ? t("common.save") : t("common.create")}
          </Button>
          {templateId ? (
            <Button
              variant="outline"
              disabled={pending}
              onClick={() => {
                if (!window.confirm(t("planner.deleteConfirm"))) return;
                start(async () => {
                  const r = await deleteTemplate(templateId);
                  if (!r.ok) return setError(r.error);
                  router.push("/training/plans");
                  router.refresh();
                });
              }}
            >
              {t("planner.delete")}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
