"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/display";
import { Field, Input } from "@/components/ui/form-controls";
import { sendMagicLink, signInWithPassword, type AuthFormState } from "../actions";

export function LoginForm({ next, linkError }: { next?: string; linkError?: boolean }) {
  const t = useTranslations("auth");
  const [pwState, pwAction, pwPending] = useActionState<AuthFormState, FormData>(signInWithPassword, undefined);
  const [mlState, mlAction, mlPending] = useActionState<AuthFormState, FormData>(sendMagicLink, undefined);

  return (
    <div className="flex flex-col gap-5">
      {linkError ? <Alert tone="danger">{t("linkInvalid")}</Alert> : null}
      <form action={pwAction} className="flex flex-col gap-4">
        <input type="hidden" name="next" value={next ?? ""} />
        <Field label={t("email")} htmlFor="email">
          <Input id="email" name="email" type="email" autoComplete="email" required />
        </Field>
        <Field label={t("password")} htmlFor="password">
          <Input id="password" name="password" type="password" autoComplete="current-password" required />
        </Field>
        {pwState?.error ? <Alert tone="danger">{t(pwState.error as "invalidCredentials")}</Alert> : null}
        <Button type="submit" size="lg" disabled={pwPending}>
          {pwPending ? t("signingIn") : t("signIn")}
        </Button>
      </form>

      <div className="text-muted-foreground flex items-center gap-3 text-xs">
        <span className="bg-border h-px flex-1" />
        {t("or")}
        <span className="bg-border h-px flex-1" />
      </div>

      <form action={mlAction} className="flex flex-col gap-3">
        <Field label={t("email")} htmlFor="ml-email">
          <Input id="ml-email" name="email" type="email" autoComplete="email" required />
        </Field>
        {mlState?.message ? <Alert tone="success">{t("magicLinkSent")}</Alert> : null}
        <Button type="submit" variant="secondary" disabled={mlPending}>
          {t("magicLink")}
        </Button>
      </form>
    </div>
  );
}
