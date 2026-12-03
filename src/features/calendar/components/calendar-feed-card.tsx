"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createCalendarFeed, revokeCalendarFeed } from "../server/actions";

/** Create / regenerate / revoke the private iCal link. The link is shown once. */
export function CalendarFeedCard({ feed }: { feed: { created_at: string; last_used_at: string | null } | null }) {
  const t = useTranslations("calendar");
  const tc = useTranslations();
  const format = useFormatter();
  const locale = useLocale();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const shownUrl = url && locale === "en" ? `${url}?lang=en` : url;

  const create = () => {
    if (feed && !confirm(t("regenerateConfirm"))) return;
    start(async () => {
      const r = await createCalendarFeed();
      if (r.ok) {
        setUrl(r.data.url);
        setError(null);
        setCopied(false);
        router.refresh();
      } else setError(r.error);
    });
  };
  const revoke = () => {
    if (!confirm(t("revokeConfirm"))) return;
    start(async () => {
      const r = await revokeCalendarFeed();
      if (r.ok) {
        setUrl(null);
        router.refresh();
      } else setError(r.error);
    });
  };

  return (
    <div className="flex flex-col gap-3 text-sm" data-testid="calendar-feed">
      <p className="text-muted-foreground">{t("help")}</p>
      {shownUrl ? (
        <div className="flex flex-col gap-2">
          <p className="text-warning text-xs">{t("shownOnce")}</p>
          <div className="flex gap-2">
            <input
              readOnly
              value={shownUrl}
              aria-label={t("link")}
              onFocus={(e) => e.currentTarget.select()}
              className="border-border bg-background h-9 min-w-0 flex-1 rounded-md border px-2 font-mono text-xs"
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="h-9"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(shownUrl);
                  setCopied(true);
                } catch {
                  setCopied(false);
                }
              }}
            >
              <Copy aria-hidden /> {copied ? t("copied") : t("copy")}
            </Button>
          </div>
        </div>
      ) : feed ? (
        <p>
          {t("active", { date: format.dateTime(new Date(feed.created_at), "short") })}
          {" · "}
          {feed.last_used_at ? t("lastUsed", { date: format.dateTime(new Date(feed.last_used_at), "dateTime") }) : t("neverUsed")}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={create} disabled={pending} variant={feed ? "secondary" : "default"}>
          {feed ? t("regenerate") : t("create")}
        </Button>
        {feed ? (
          <Button type="button" variant="ghost" onClick={revoke} disabled={pending}>
            {t("revoke")}
          </Button>
        ) : null}
      </div>
      {error ? (
        <p className="text-danger text-xs" role="alert">
          {tc(`errors.${error}` as "errors.unexpected")}
        </p>
      ) : null}
    </div>
  );
}
