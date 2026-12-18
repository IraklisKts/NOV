"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form-controls";
import { updateFullName } from "../actions";

/** Lets every user set the name shown in the app (greeting, notes, staff lists). */
export function ProfileNameForm({ fullName }: { fullName: string }) {
  const t = useTranslations();
  const [state, action, pending] = useActionState(updateFullName, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <Field
        label={t("settings.fullName")}
        htmlFor="fullName"
        hint={t("settings.fullNameHint")}
        error={state && !state.ok ? t(`errors.${state.error ?? "unexpected"}` as "errors.unexpected") : undefined}
      >
        <Input id="fullName" name="fullName" defaultValue={fullName} minLength={2} maxLength={120} autoComplete="name" required />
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
