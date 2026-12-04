"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { useLeaveGuard } from "@/components/ui/leave-guard";
import { Alert } from "@/components/ui/display";
import { Select } from "@/components/ui/form-controls";
import { BlockEditor, type DrillOption } from "./block-editor";
import { blocksSchema, type Block } from "./schemas";
import { applyTemplate, saveSessionPlan, saveTemplate } from "./actions";

export function SessionPlan({
  sessionId,
  initialBlocks,
  drills,
  templates,
  canEdit,
  sessionMinutes,
}: {
  sessionId: string;
  initialBlocks: Block[];
  drills: DrillOption[];
  templates: { id: string; name: string }[];
  canEdit: boolean;
  sessionMinutes: number;
}) {
  const t = useTranslations();
  const [pending, start] = useTransition();
  const [blocks, setBlocks] = useState<Block[]>(initialBlocks);
  const [dirty, setDirty] = useState(false);
  const [templateId, setTemplateId] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const done = (r: { ok: boolean; error?: string }, okText: string) => {
    setMessage(
      r.ok ? { ok: true, text: okText } : { ok: false, text: t(`errors.${r.error ?? "unexpected"}` as "errors.unexpected") },
    );
  };
  const valid = blocksSchema.safeParse(blocks).success;
  const leaveGuard = useLeaveGuard({
    when: dirty && canEdit,
    onSave: valid
      ? async () => {
          const r = await saveSessionPlan(sessionId, blocks);
          if (r.ok) setDirty(false);
          return r.ok;
        }
      : undefined,
  });

  return (
    <div className="flex flex-col gap-4">
      {leaveGuard}
      <BlockEditor
        blocks={blocks}
        onChange={(b) => {
          setBlocks(b);
          setDirty(true);
          setMessage(null);
        }}
        drills={drills}
        readOnly={!canEdit}
        sessionMinutes={sessionMinutes}
      />
      {canEdit ? (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            disabled={pending || !dirty || !valid}
            onClick={() =>
              start(async () => {
                const r = await saveSessionPlan(sessionId, blocks);
                if (r.ok) setDirty(false);
                done(r, t("common.saved"));
              })
            }
          >
            {pending ? t("common.saving") : t("common.save")}
          </Button>
          {templates.length > 0 ? (
            <>
              <Select
                aria-label={t("planner.applyTemplate")}
                value={templateId}
                onChange={(e) => setTemplateId(e.target.value)}
                className="w-56"
              >
                <option value="">{t("planner.applyTemplate")}…</option>
                {templates.map((tp) => (
                  <option key={tp.id} value={tp.id}>
                    {tp.name}
                  </option>
                ))}
              </Select>
              <Button
                variant="secondary"
                disabled={pending || !templateId}
                onClick={() => {
                  if (blocks.length > 0 && !window.confirm(t("planner.applyConfirm"))) return;
                  start(async () => {
                    const r = await applyTemplate(sessionId, templateId);
                    done(r, t("common.saved"));
                    if (r.ok) {
                      setBlocks(r.data);
                      setDirty(false);
                    }
                  });
                }}
              >
                {t("planner.applyTemplate")}
              </Button>
            </>
          ) : null}
          <Button
            variant="ghost"
            disabled={pending || blocks.length === 0 || !valid}
            onClick={() => {
              const name = window.prompt(t("planner.templateName"));
              if (!name?.trim()) return;
              start(async () => {
                const r = await saveTemplate(null, { name, description: "", visibility: "organization", blocks });
                done(r, t("planner.templateSaved"));
              });
            }}
          >
            {t("planner.saveAsTemplate")}
          </Button>
        </div>
      ) : null}
      {message ? <Alert tone={message.ok ? "success" : "danger"}>{message.text}</Alert> : null}
      {canEdit ? <p className="text-muted-foreground text-xs">{t("planner.copyNote")}</p> : null}
    </div>
  );
}
