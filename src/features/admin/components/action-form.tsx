"use client";

import { useActionState, useEffect, useRef, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/display";
import type { FormState } from "../server/actions";

/**
 * Simple progressive-enhancement form for admin CRUD (plain <form> + Server
 * Action). Interactive domain forms use React Hook Form instead.
 */
export function ActionForm({
  action,
  children,
  submitLabel,
  className,
  variant = "default",
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  children: ReactNode;
  submitLabel: string;
  className?: string;
  variant?: "default" | "secondary" | "outline" | "danger" | "ghost";
}) {
  const t = useTranslations();
  const [state, formAction, pending] = useActionState(action, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) ref.current?.reset();
  }, [state]);

  const fieldErrors = state && !state.ok ? state.fieldErrors : undefined;
  return (
    <form ref={ref} action={formAction} className={className ?? "flex flex-col gap-3"}>
      {children}
      {fieldErrors ? (
        <Alert tone="danger">
          <ul>
            {Object.entries(fieldErrors).map(([k, v]) => (
              <li key={k}>
                {k}: {t(`errors.${v[0]}` as "errors.invalid")}
              </li>
            ))}
          </ul>
        </Alert>
      ) : state && !state.ok ? (
        <Alert tone="danger">{t(`errors.${state.error}` as "errors.unexpected")}</Alert>
      ) : null}
      {state?.ok ? <Alert tone="success">{t("common.saved")}</Alert> : null}
      <div>
        <Button type="submit" variant={variant} size="sm" disabled={pending}>
          {pending ? t("common.saving") : submitLabel}
        </Button>
      </div>
    </form>
  );
}
