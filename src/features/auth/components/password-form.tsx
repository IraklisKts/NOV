"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Button, ButtonLink } from "@/components/ui/button";
import { Alert } from "@/components/ui/display";
import { Field, Input } from "@/components/ui/form-controls";
import { updatePassword, type AuthFormState } from "../actions";

export function PasswordForm({ continueHref }: { continueHref?: string }) {
  const t = useTranslations();
  const [state, action, pending] = useActionState<AuthFormState, FormData>(updatePassword, undefined);

  return (
    <form action={action} className="flex flex-col gap-4">
      <Field label={t("auth.newPassword")} htmlFor="password" hint={t("auth.setPasswordHelp")}>
        <Input id="password" name="password" type="password" autoComplete="new-password" minLength={10} required />
      </Field>
      <Field label={t("auth.confirmPassword")} htmlFor="confirm">
        <Input id="confirm" name="confirm" type="password" autoComplete="new-password" minLength={10} required />
      </Field>
      {state?.error ? <Alert tone="danger">{t(`auth.${state.error}` as "auth.passwordMismatch")}</Alert> : null}
      {state?.message ? (
        <Alert tone="success">
          {t("auth.passwordUpdated")}
          {continueHref ? (
            <ButtonLink href={continueHref} variant="link" className="px-0">
              {t("common.next")} →
            </ButtonLink>
          ) : null}
        </Alert>
      ) : null}
      <Button type="submit" disabled={pending}>
        {pending ? t("common.saving") : t("common.save")}
      </Button>
    </form>
  );
}
