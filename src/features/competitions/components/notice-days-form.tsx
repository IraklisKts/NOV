"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form-controls";
import { updateCompetitionNoticeDays } from "@/features/shell/actions";
import { MAX_NOTICE_DAYS, MIN_NOTICE_DAYS } from "../domain/phases";

/** Club admins: how many days before a competition phase the home page reminds everyone. */
export function NoticeDaysForm({ days, canEdit }: { days: number; canEdit: boolean }) {
  const t = useTranslations();
  const [state, action, pending] = useActionState(updateCompetitionNoticeDays, undefined);
  if (!canEdit) return <p className="text-sm">{t("competitions.noticeReadOnly", { days })}</p>;
  return (
    <form action={action} className="flex flex-col gap-3">
      <Field
        label={t("competitions.noticeDaysLabel")}
        htmlFor="notice-days"
        hint={t("competitions.noticeDaysHint")}
        error={state && !state.ok ? t(`errors.${state.error ?? "unexpected"}` as "errors.unexpected") : undefined}
      >
        <Input
          id="notice-days"
          name="days"
          type="number"
          inputMode="numeric"
          min={MIN_NOTICE_DAYS}
          max={MAX_NOTICE_DAYS}
          defaultValue={days}
          className="w-28"
          required
        />
      </Field>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {t("settings.save")}
        </Button>
        {state?.ok ? <span className="text-success text-sm">{t("settings.saved")}</span> : null}
      </div>
    </form>
  );
}
