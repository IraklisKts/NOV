"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/display";
import { Field, Input, Select } from "@/components/ui/form-controls";
import { SITUATIONS } from "../domain/presets";
import type { TacticMeta } from "../schemas";
import { createFolder, createTactic } from "../server/actions";

export function NewTacticForm({ folders: initialFolders }: { folders: { id: string; name: string }[] }) {
  const t = useTranslations("tactics");
  const tc = useTranslations();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [folders, setFolders] = useState(initialFolders);
  const [error, setError] = useState<string | null>(null);
  const [meta, setMeta] = useState<TacticMeta>({
    name: "",
    description: "",
    situation: "attack_6v6_4_2",
    pool_length_m: 25,
    pool_width_m: 20,
    visibility: "organization",
    folder_id: null,
  });

  return (
    <form
      className="flex max-w-xl flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          setError(null);
          const r = await createTactic(meta);
          if (!r.ok) return setError(r.error);
          router.push(`/tactics/${r.data.id}`);
        });
      }}
    >
      <Field label={t("name")} htmlFor="nt-name">
        <Input
          id="nt-name"
          required
          maxLength={120}
          value={meta.name}
          onChange={(e) => setMeta({ ...meta, name: e.target.value })}
        />
      </Field>
      <Field label={t("situation")} htmlFor="nt-sit">
        <Select
          id="nt-sit"
          value={meta.situation}
          onChange={(e) => setMeta({ ...meta, situation: e.target.value as TacticMeta["situation"] })}
        >
          {SITUATIONS.map((s) => (
            <option key={s} value={s}>
              {t(`situations.${s}`)}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t("pool")} htmlFor="nt-pool">
        <Select
          id="nt-pool"
          value={meta.pool_length_m}
          onChange={(e) => setMeta({ ...meta, pool_length_m: Number(e.target.value) as 25 | 30 })}
        >
          <option value={25}>{t("pool25")}</option>
          <option value={30}>{t("pool30")}</option>
        </Select>
      </Field>
      <Field label={t("folder")} htmlFor="nt-folder">
        <div className="flex gap-2">
          <Select
            id="nt-folder"
            value={meta.folder_id ?? ""}
            onChange={(e) => setMeta({ ...meta, folder_id: e.target.value || null })}
          >
            <option value="">{t("noFolder")}</option>
            {folders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </Select>
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              const name = window.prompt(t("newFolder"))?.trim();
              if (!name) return;
              start(async () => {
                const r = await createFolder(name);
                if (!r.ok) return setError(r.error);
                setFolders([...folders, { id: r.data.id, name }]);
                setMeta((m) => ({ ...m, folder_id: r.data.id }));
              });
            }}
          >
            {t("newFolder")}
          </Button>
        </div>
      </Field>
      <Field label={tc("drills.visibility")} htmlFor="nt-vis">
        <Select
          id="nt-vis"
          value={meta.visibility}
          onChange={(e) => setMeta({ ...meta, visibility: e.target.value as TacticMeta["visibility"] })}
        >
          <option value="organization">{tc("drills.visibilityOrg")}</option>
          <option value="private">{tc("drills.visibilityPrivate")}</option>
        </Select>
      </Field>
      {error ? <Alert tone="danger">{tc(`errors.${error}` as "errors.unexpected")}</Alert> : null}
      <div>
        <Button type="submit" disabled={pending || !meta.name.trim()}>
          {t("create")}
        </Button>
      </div>
    </form>
  );
}
