"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/display";
import { reopenMatchStats, startLiveMatch, verifyMatchStats } from "../server/actions";

function useRun() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (!r.ok) setError(r.error ?? "unexpected");
      else router.refresh();
    });
  return { pending, error, run };
}

export function StartLiveButton({ matchId }: { matchId: string }) {
  const t = useTranslations();
  const { pending, error, run } = useRun();
  return (
    <div className="flex flex-col gap-2">
      <div>
        <Button size="lg" disabled={pending} onClick={() => run(() => startLiveMatch(matchId))}>
          {t("live.start")}
        </Button>
      </div>
      {error ? <Alert tone="danger">{t(`errors.${error}` as "errors.unexpected")}</Alert> : null}
    </div>
  );
}

export function VerifyButtons({ matchId, verified }: { matchId: string; verified: boolean }) {
  const t = useTranslations();
  const { pending, error, run } = useRun();
  return (
    <div className="flex flex-col gap-2">
      <div>
        {verified ? (
          <Button variant="outline" disabled={pending} onClick={() => run(() => reopenMatchStats(matchId))}>
            {t("review.reopen")}
          </Button>
        ) : (
          <Button disabled={pending} onClick={() => run(() => verifyMatchStats(matchId))}>
            {t("review.verify")}
          </Button>
        )}
      </div>
      {error ? <Alert tone="danger">{t(`errors.${error}` as "errors.unexpected")}</Alert> : null}
    </div>
  );
}
