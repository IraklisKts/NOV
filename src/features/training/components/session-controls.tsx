"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { RotateCcw, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/display";
import { Textarea } from "@/components/ui/form-controls";
import { addSessionNote, cancelSeriesFrom, setSessionStatus } from "../server/actions";

/** Cancelling a scheduled session (or the rest of its series), and bringing a cancelled one back. */
export function CancelControls({ sessionId, cancelled, inSeries }: { sessionId: string; cancelled: boolean; inSeries: boolean }) {
  const t = useTranslations();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, confirmKey?: "cancelConfirm" | "cancelSeriesConfirm") =>
    start(async () => {
      if (confirmKey && !window.confirm(t(`training.${confirmKey}`))) return;
      setError(null);
      const r = await fn();
      if (!r.ok) setError(r.error ?? "unexpected");
      router.refresh();
    });

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {cancelled ? (
          <Button variant="outline" disabled={pending} onClick={() => run(() => setSessionStatus(sessionId, "scheduled"))}>
            <RotateCcw aria-hidden /> {t("training.reinstate")}
          </Button>
        ) : (
          <>
            <Button
              variant="ghost"
              size="sm"
              className="text-danger"
              disabled={pending}
              onClick={() => run(() => setSessionStatus(sessionId, "cancelled"), "cancelConfirm")}
            >
              <XCircle aria-hidden /> {t("training.cancelSession")}
            </Button>
            {inSeries ? (
              <Button
                variant="ghost"
                size="sm"
                className="text-danger"
                disabled={pending}
                onClick={() => run(() => cancelSeriesFrom(sessionId), "cancelSeriesConfirm")}
              >
                {t("training.cancelSeriesFuture")}
              </Button>
            ) : null}
          </>
        )}
      </div>
      {error ? <Alert tone="danger">{t(`errors.${error}` as "errors.unexpected")}</Alert> : null}
    </div>
  );
}

export function AddNoteForm({ sessionId }: { sessionId: string }) {
  const t = useTranslations();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          setError(null);
          const r = await addSessionNote(sessionId, body);
          if (!r.ok) return setError(r.error);
          setBody("");
          router.refresh();
        });
      }}
    >
      <Textarea
        aria-label={t("training.addNote")}
        placeholder={t("training.notePlaceholder")}
        value={body}
        maxLength={5000}
        onChange={(e) => setBody(e.target.value)}
      />
      {error ? <Alert tone="danger">{t(`errors.${error}` as "errors.unexpected")}</Alert> : null}
      <div>
        <Button type="submit" size="sm" disabled={pending || body.trim() === ""}>
          {t("training.addNote")}
        </Button>
      </div>
    </form>
  );
}
