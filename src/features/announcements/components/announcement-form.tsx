"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/display";
import { Checkbox, Field, Input, Textarea } from "@/components/ui/form-controls";
import { announcementSchema, type AnnouncementInput } from "../schemas";
import { deleteAnnouncement, publishAnnouncement } from "../server/actions";

export function AnnouncementForm({
  teamSeasons,
  canPostClubWide,
}: {
  teamSeasons: { id: string; label: string }[];
  canPostClubWide: boolean;
}) {
  const t = useTranslations();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const form = useForm<AnnouncementInput>({
    resolver: zodResolver(announcementSchema) as never,
    defaultValues: {
      title: "",
      body: "",
      pinned: false,
      expires_on: null,
      team_season_ids: canPostClubWide ? [] : teamSeasons.slice(0, 1).map((x) => x.id),
    },
  });
  const err = (k: keyof AnnouncementInput) => {
    const m = form.formState.errors[k]?.message;
    return m ? t(`errors.${m}` as "errors.required") : undefined;
  };

  const onSubmit = form.handleSubmit((values) => {
    if (!canPostClubWide && values.team_season_ids.length === 0) {
      setMessage({ ok: false, text: t("announcements.audienceRequired") });
      return;
    }
    start(async () => {
      const r = await publishAnnouncement(values);
      if (!r.ok) return setMessage({ ok: false, text: t(`errors.${r.error}` as "errors.unexpected") });
      setMessage({ ok: true, text: t("announcements.published") });
      form.reset();
      router.refresh();
    });
  });

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <Field label={t("announcements.titleLabel")} htmlFor="a-title" error={err("title")}>
        <Input id="a-title" maxLength={160} {...form.register("title")} />
      </Field>
      <Field label={t("announcements.body")} htmlFor="a-body" error={err("body")}>
        <Textarea id="a-body" maxLength={5000} {...form.register("body")} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("announcements.expiresAt")} htmlFor="a-exp" hint={t("common.optional")}>
          <Input id="a-exp" type="date" {...form.register("expires_on", { setValueAs: (v) => (v ? v : null) })} />
        </Field>
        <label className="flex h-10 cursor-pointer items-center gap-2 self-start text-sm sm:mt-[1.625rem]">
          <Checkbox {...form.register("pinned")} /> {t("announcements.pinned")}
        </label>
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">{t("announcements.audience")}</legend>
        {canPostClubWide ? <p className="text-muted-foreground text-xs">{t("announcements.wholeClubHint")}</p> : null}
        {teamSeasons.map((ts) => (
          <label key={ts.id} className="flex items-center gap-2 text-sm">
            <Checkbox value={ts.id} {...form.register("team_season_ids")} /> {ts.label}
          </label>
        ))}
        <p className="text-muted-foreground text-xs">{t("announcements.staffOnly")}</p>
      </fieldset>
      {message ? <Alert tone={message.ok ? "success" : "danger"}>{message.text}</Alert> : null}
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? t("common.saving") : t("announcements.publish")}
        </Button>
      </div>
    </form>
  );
}

export function DeleteAnnouncementButton({ id }: { id: string }) {
  const t = useTranslations();
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={pending}
      onClick={() => {
        if (!window.confirm(t("announcements.deleteConfirm"))) return;
        start(async () => {
          await deleteAnnouncement(id);
          router.refresh();
        });
      }}
    >
      {t("announcements.delete")}
    </Button>
  );
}
