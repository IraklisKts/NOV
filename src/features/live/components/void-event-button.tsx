"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { voidEvent } from "../server/actions";

export function VoidEventButton({ eventId }: { eventId: string }) {
  const t = useTranslations("review");
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={pending}
      onClick={() => {
        const reason = window.prompt(t("voidReason"));
        if (reason === null) return;
        start(async () => {
          await voidEvent(eventId, reason);
          router.refresh();
        });
      }}
    >
      {t("void")}
    </Button>
  );
}
