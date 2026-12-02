"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/display";
import { Textarea } from "@/components/ui/form-controls";
import { addSessionNote, cancelSeriesFrom, setSessionStatus } from "../server/actions";

export function SessionStatusControls({
  sessionId,
  status,
  inSeries,
}: {
  sessionId: string;
  status: "scheduled" | "completed" | "cancelled";
  inSeries: boolean;
}) {
  const t = useTranslations();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (!r.ok) setError(r.error ?? "unexpected");
      router.refresh();
    });

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {status === "scheduled" ? (
          <>
            <Button
              variant="secondary"
              size="sm"
              disabled={pending}
              onClick={() => run(() => setSessionStatus(sessionId, "completed"))}
            >
              {t("training.markCompleted")}
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={pending}
              onClick={() => run(() => setSessionStatus(sessionId, "cancelled"))}
            >
              {t("training.cancelSession")}
            </Button>
            {inSeries ? (
              <Button variant="outline" size="sm" disabled={pending} onClick={() => run(() => cancelSeriesFrom(sessionId))}>
                {t("training.cancelSeriesFuture")}
              </Button>
            ) : null}
          </>
        ) : (
          <Button
            variant="outline"
            size="sm"
            disabled={pending}
            onClick={() => run(() => setSessionStatus(sessionId, "scheduled"))}
          >
            {t("training.reinstate")}
          </Button>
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
